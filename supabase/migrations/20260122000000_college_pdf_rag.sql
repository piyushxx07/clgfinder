create extension if not exists vector with schema extensions;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('college-documents', 'college-documents', false, 10485760, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['application/pdf'];

create table if not exists public.rag_documents (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('shared', 'private')),
  title text not null,
  college_id text,
  academic_year text not null,
  source_url text,
  storage_path text not null unique,
  page_count integer not null check (page_count > 0),
  chunk_count integer not null check (chunk_count > 0),
  status text not null check (status in ('ready', 'deleting', 'failed')),
  created_at timestamptz not null default now()
);

create table if not exists public.rag_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.rag_documents(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  page_number integer not null check (page_number > 0),
  content text not null,
  embedding extensions.vector(768) not null,
  created_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index if not exists rag_documents_owner_scope_idx
  on public.rag_documents (owner_id, scope, created_at desc);
create index if not exists rag_chunks_document_page_idx
  on public.rag_chunks (document_id, page_number);
create index if not exists rag_chunks_embedding_hnsw_idx
  on public.rag_chunks using hnsw (embedding extensions.vector_cosine_ops);

alter table public.rag_documents enable row level security;
alter table public.rag_chunks enable row level security;

revoke all on public.rag_documents, public.rag_chunks from public, anon, authenticated;
grant select on public.rag_documents, public.rag_chunks to authenticated;

drop policy if exists "Signed-in users can read shared or owned documents" on public.rag_documents;
create policy "Signed-in users can read shared or owned documents"
  on public.rag_documents for select to authenticated
  using (status = 'ready' and (scope = 'shared' or owner_id = (select auth.uid())));

drop policy if exists "Signed-in users can read shared or owned chunks" on public.rag_chunks;
create policy "Signed-in users can read shared or owned chunks"
  on public.rag_chunks for select to authenticated
  using (
    exists (
      select 1
      from public.rag_documents as document
      where document.id = rag_chunks.document_id
        and document.status = 'ready'
        and (document.scope = 'shared' or document.owner_id = (select auth.uid()))
    )
  );

create or replace function public.ingest_rag_document(p_document jsonb, p_chunks jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  inserted_document_id uuid := (p_document ->> 'id')::uuid;
begin
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) = 0 then
    raise exception 'At least one PDF chunk is required';
  end if;

  insert into public.rag_documents (
    id, owner_id, scope, title, college_id, academic_year, source_url,
    storage_path, page_count, chunk_count, status
  ) values (
    inserted_document_id,
    (p_document ->> 'owner_id')::uuid,
    p_document ->> 'scope',
    p_document ->> 'title',
    nullif(p_document ->> 'college_id', ''),
    p_document ->> 'academic_year',
    nullif(p_document ->> 'source_url', ''),
    p_document ->> 'storage_path',
    (p_document ->> 'page_count')::integer,
    (p_document ->> 'chunk_count')::integer,
    p_document ->> 'status'
  );

  insert into public.rag_chunks (
    document_id, owner_id, chunk_index, page_number, content, embedding
  )
  select
    inserted_document_id,
    (p_document ->> 'owner_id')::uuid,
    (item.chunk ->> 'chunk_index')::integer,
    (item.chunk ->> 'page_number')::integer,
    item.chunk ->> 'content',
    (item.chunk ->> 'embedding')::extensions.vector(768)
  from jsonb_array_elements(p_chunks) as item(chunk);

  return inserted_document_id;
end;
$$;

create or replace function public.match_rag_chunks(
  query_embedding extensions.vector(768),
  requester_id uuid,
  match_count integer default 8
)
returns table (
  chunk_id uuid,
  document_id uuid,
  content text,
  page_number integer,
  title text,
  college_id text,
  academic_year text,
  source_url text,
  scope text,
  similarity real
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    chunk.id,
    document.id,
    chunk.content,
    chunk.page_number,
    document.title,
    document.college_id,
    document.academic_year,
    document.source_url,
    document.scope,
    (1 - (chunk.embedding <=> query_embedding))::real
  from public.rag_chunks as chunk
  join public.rag_documents as document on document.id = chunk.document_id
  where document.status = 'ready'
    and (document.scope = 'shared' or document.owner_id = requester_id)
  order by chunk.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 8);
$$;

revoke all on function public.ingest_rag_document(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.match_rag_chunks(extensions.vector, uuid, integer) from public, anon, authenticated;
grant execute on function public.ingest_rag_document(jsonb, jsonb) to service_role;
grant execute on function public.match_rag_chunks(extensions.vector, uuid, integer) to service_role;
