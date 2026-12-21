alter table public.college_interest_requests
  drop constraint if exists college_interest_requests_status_check;

alter table public.college_interest_requests
  add constraint college_interest_requests_status_check
  check (status in ('pending', 'done'));
