create table if not exists public.rag_settings (
  id smallint primary key check (id = 1),
  agent_name text not null check (char_length(btrim(agent_name)) between 1 and 40),
  updated_at timestamptz not null default now()
);

insert into public.rag_settings (id, agent_name)
values (1, 'Priya')
on conflict (id) do nothing;

alter table public.rag_settings enable row level security;
revoke all on public.rag_settings from public, anon, authenticated;
grant select, insert, update on public.rag_settings to service_role;

create or replace function public.set_rag_agent_name(p_agent_name text)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  normalized_name text := btrim(p_agent_name);
begin
  if normalized_name is null or char_length(normalized_name) not between 1 and 40 then
    raise exception 'Assistant name must be between 1 and 40 characters';
  end if;

  insert into public.rag_settings (id, agent_name, updated_at)
  values (1, normalized_name, now())
  on conflict (id) do update
    set agent_name = excluded.agent_name,
        updated_at = excluded.updated_at;

  return normalized_name;
end;
$$;

revoke all on function public.set_rag_agent_name(text) from public, anon, authenticated;
grant execute on function public.set_rag_agent_name(text) to service_role;
