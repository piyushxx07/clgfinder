create table if not exists public.rag_chat_memory (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  summary text not null default '',
  recent_history jsonb not null default '[]'::jsonb
    check (jsonb_typeof(recent_history) = 'array'),
  updated_at timestamptz not null default now()
);

alter table public.rag_chat_memory enable row level security;
revoke all on public.rag_chat_memory from public, anon, authenticated;
grant select, insert, update, delete on public.rag_chat_memory to service_role;
