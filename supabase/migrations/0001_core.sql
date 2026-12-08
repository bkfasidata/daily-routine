-- LifeUp: phase 1-2 schema (profiles, categories, tasks, habits, time logs, goals, gamification)
-- Every user table: id uuid (client generated), user_id, created_at, updated_at (set by server), deleted_at (soft delete for sync)

create extension if not exists "pgcrypto";

-- updated_at is always set by the server so devices can pull "everything changed since X"
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  locale text not null default 'vi' check (locale in ('vi','en')),
  theme text not null default 'system' check (theme in ('light','dark','system')),
  timezone text not null default 'Asia/Ho_Chi_Minh',
  week_start int not null default 1 check (week_start between 0 and 6),
  daily_goal_minutes int not null default 60,
  cefr_level text,
  xp_overrides jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------- categories ----------
create table if not exists public.categories (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null,
  icon text,
  kind text not null default 'custom' check (kind in ('personal','work','study','health','custom')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------- tasks ----------
create table if not exists public.tasks (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text,
  category_id uuid references public.categories(id) on delete set null,
  priority int not null default 2 check (priority between 1 and 4),
  status text not null default 'todo' check (status in ('todo','done')),
  due_date date,
  start_at timestamptz,
  end_at timestamptz,
  all_day boolean not null default false,
  rrule text,
  reminder_minutes int,
  completed_at timestamptz,
  google_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_at is null or start_at is null or end_at >= start_at)
);
create index if not exists tasks_user_start on public.tasks(user_id, start_at);

create table if not exists public.task_occurrences (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  occurrence_date date not null,
  status text not null default 'done' check (status in ('todo','done')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (task_id, occurrence_date)
);

create table if not exists public.time_logs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity text not null check (activity in ('gym','reading','english','work','study','other')),
  category_id uuid references public.categories(id) on delete set null,
  log_date date not null,
  minutes int not null check (minutes between 1 and 1440),
  note text,
  source_type text,
  source_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists time_logs_user_date on public.time_logs(user_id, log_date);

-- ---------- habits ----------
create table if not exists public.habits (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text not null default 'sparkles',
  color text not null default '#6366f1',
  goal_type text not null default 'check' check (goal_type in ('check','quantity')),
  target_value numeric not null default 1 check (target_value > 0),
  unit text,
  track text check (track in ('gym','reading','english')),
  frequency_type text not null default 'daily' check (frequency_type in ('daily','weekdays','times_per_week')),
  frequency_days int[] not null default '{}',
  times_per_week int check (times_per_week between 1 and 7),
  reminder_time time,
  start_date date not null default current_date,
  archived boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.habit_logs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  log_date date not null,
  value numeric not null default 0,
  status text not null default 'done' check (status in ('done','partial','skipped','rest')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (habit_id, log_date)
);

create table if not exists public.rest_days (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, date)
);

-- ---------- goals ----------
create table if not exists public.goals (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  period text not null check (period in ('week','month','year')),
  metric text not null check (metric in ('xp','tasks_done','habit_checkins','minutes_gym','minutes_reading','minutes_english')),
  target numeric not null check (target > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------- gamification ----------
-- id is a deterministic UUIDv5 of (user, event_type, source_id, event_date):
-- the same action can never earn XP twice, even from two devices.
create table if not exists public.xp_events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  source_id text not null,
  event_date date not null,
  xp int not null check (xp >= 0 and xp <= 1000),
  meta jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, event_type, source_id, event_date)
);
create index if not exists xp_events_user_date on public.xp_events(user_id, event_date);

create table if not exists public.user_achievements (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  achieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, code)
);

-- ---------- quick notes (phase 3 extends this into the full notes module) ----------
create table if not exists public.notes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  content_md text not null default '',
  folder_id uuid,
  is_pinned boolean not null default false,
  is_quick boolean not null default false,
  search_vector tsvector generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(content_md,''))) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists notes_search on public.notes using gin(search_vector);

-- total XP and level are derived, never stored
create or replace view public.user_xp_totals with (security_invoker = true) as
  select user_id, coalesce(sum(xp),0)::int as total_xp
  from public.xp_events where deleted_at is null group by user_id;

-- ---------- triggers + RLS for every user table ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','categories','tasks','task_occurrences','time_logs','habits','habit_logs','rest_days','goals','xp_events','user_achievements','notes']
  loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('create index if not exists %I_user_updated on public.%I(user_id, updated_at)', t, t);
  end loop;
end $$;

-- realtime: let other devices know something changed
do $$
declare t text;
begin
  foreach t in array array['categories','tasks','task_occurrences','time_logs','habits','habit_logs','rest_days','goals','xp_events','user_achievements','profiles','notes']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;
