-- One row per AI call, used to cap spending. Only the edge function (service role) touches it.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index ai_usage_user_time on public.ai_usage (user_id, created_at);
create index ai_usage_time on public.ai_usage (created_at);
alter table public.ai_usage enable row level security;
