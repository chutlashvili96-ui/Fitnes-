-- Additive recovery and effort tracking for existing user accounts.
alter table public.workout_sets
  add column if not exists effort_rating smallint;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'workout_sets_effort_rating_check') then
    alter table public.workout_sets add constraint workout_sets_effort_rating_check
      check (effort_rating is null or effort_rating between 1 and 10);
  end if;
end $$;

create table if not exists public.recovery_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_on date not null default current_date,
  fatigue smallint not null check (fatigue between 1 and 10),
  soreness smallint not null check (soreness between 1 and 10),
  sleep_hours numeric(4,1) check (sleep_hours between 0 and 24),
  pain_reported boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, logged_on)
);

create index if not exists recovery_logs_user_day_idx on public.recovery_logs(user_id, logged_on desc);
alter table public.recovery_logs enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'recovery_logs' and policyname = 'recovery_logs_owner') then
    create policy recovery_logs_owner on public.recovery_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
  end if;
end $$;
