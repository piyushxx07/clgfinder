create table if not exists public.assistant_answer_cache (
  id uuid primary key default gen_random_uuid(),
  context_hash text not null,
  query_key text not null,
  answer text not null,
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  model_name text not null,
  query_embedding extensions.vector(768) not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  unique (context_hash, query_key)
);

create index if not exists assistant_answer_cache_context_expiry_idx
  on public.assistant_answer_cache (context_hash, expires_at desc);
create index if not exists assistant_answer_cache_embedding_idx
  on public.assistant_answer_cache
  using hnsw (query_embedding extensions.vector_cosine_ops);

alter table public.assistant_answer_cache enable row level security;
revoke all on public.assistant_answer_cache from public, anon, authenticated;
grant select, insert, update, delete on public.assistant_answer_cache to service_role;

create or replace function public.match_assistant_answer_cache(
  p_query_embedding extensions.vector(768),
  p_context_hash text,
  p_similarity_threshold real default 0.95
)
returns table (
  answer text,
  sources jsonb,
  model_name text,
  similarity real
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    cache.answer,
    cache.sources,
    cache.model_name,
    (1 - (cache.query_embedding <=> p_query_embedding))::real
  from public.assistant_answer_cache as cache
  where cache.context_hash = p_context_hash
    and cache.expires_at > now()
    and (1 - (cache.query_embedding <=> p_query_embedding)) >= p_similarity_threshold
  order by cache.query_embedding <=> p_query_embedding
  limit 1;
$$;

create or replace function public.store_assistant_answer_cache(
  p_query_embedding extensions.vector(768),
  p_context_hash text,
  p_query_key text,
  p_answer text,
  p_sources jsonb,
  p_model_name text
)
returns void
language plpgsql
security invoker
set search_path = public, extensions
as $$
begin
  insert into public.assistant_answer_cache (
    context_hash,
    query_key,
    answer,
    sources,
    model_name,
    query_embedding,
    created_at,
    expires_at
  ) values (
    p_context_hash,
    p_query_key,
    p_answer,
    p_sources,
    p_model_name,
    p_query_embedding,
    now(),
    now() + interval '30 days'
  )
  on conflict (context_hash, query_key)
  do update set
    answer = excluded.answer,
    sources = excluded.sources,
    model_name = excluded.model_name,
    query_embedding = excluded.query_embedding,
    created_at = now(),
    expires_at = now() + interval '30 days';

  delete from public.assistant_answer_cache
  where id in (
    select id
    from public.assistant_answer_cache
    where expires_at <= now()
    order by expires_at
    limit 100
  );
end;
$$;

revoke all on function public.match_assistant_answer_cache(extensions.vector, text, real) from public, anon, authenticated;
revoke all on function public.store_assistant_answer_cache(extensions.vector, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.match_assistant_answer_cache(extensions.vector, text, real) to service_role;
grant execute on function public.store_assistant_answer_cache(extensions.vector, text, text, text, jsonb, text) to service_role;
