-- Starter PostgreSQL schema for Supabase. Keep source/year metadata with sourced facts.
create extension if not exists pgcrypto;

create table if not exists public.colleges (
  id text primary key,
  name text not null,
  city text not null,
  state text not null,
  program text not null default 'B.Tech / Engineering',
  nirf_engineering_rank integer,
  nirf_year integer,
  annual_tuition_inr integer check (annual_tuition_inr is null or annual_tuition_inr >= 0),
  first_year_fee_inr integer,
  four_year_tuition_inr integer,
  hostel_annual_inr integer,
  residential_annual_cost_inr integer,
  residential_required boolean,
  fee_year text,
  hostel_year text,
  fee_notes text,
  admission_route text,
  placement_year text,
  placement_rate_pct numeric(5,2),
  average_package_lpa numeric(8,2),
  median_package_lpa numeric(8,2),
  highest_package_lpa numeric(8,2),
  branch_placements jsonb not null default '{}'::jsonb,
  branches text[] not null default '{}',
  facilities text[] not null default '{}',
  scholarships text[] not null default '{}',
  accreditation text,
  safety_info text,
  data_status text not null default 'needs verification',
  sources jsonb not null default '[]'::jsonb
);

create table if not exists public.student_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  preferred_location text not null default '',
  max_budget integer not null default 250000 check (max_budget >= 0),
  interests text[] not null default '{}',
  campus_type text not null default 'Any' check (campus_type in ('Any', 'Public', 'Private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.student_preferences enable row level security;
alter table public.assistant_messages enable row level security;

create policy "Users manage their own preferences" on public.student_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage their own assistant messages" on public.assistant_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- College catalog is publicly readable for this demo; writes are reserved for trusted service roles.
alter table public.colleges enable row level security;
create policy "Anyone can read college catalog" on public.colleges
  for select using (true);
