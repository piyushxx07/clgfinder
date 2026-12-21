create table if not exists public.college_interest_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  student_name text not null,
  college_id text not null,
  college_name text not null,
  phone_number text not null check (char_length(phone_number) between 7 and 16),
  status text not null default 'pending' check (status = 'pending'),
  approved_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists college_interest_requests_created_at_idx
  on public.college_interest_requests (created_at desc);

alter table public.college_interest_requests enable row level security;
revoke all on public.college_interest_requests from public, anon, authenticated;
grant select, insert, update, delete on public.college_interest_requests to service_role;
