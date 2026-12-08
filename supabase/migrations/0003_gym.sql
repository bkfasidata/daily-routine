-- LifeUp phase 4: gym (custom exercises, weekly plans, workouts, sets, personal records)
-- Built-in exercises live in the app code (src/features/gym/lib/library.ts) with ids like "bench-press";
-- custom exercises are rows here (uuid). Sets and plan items therefore store exercise_id as text.

create table if not exists public.exercises (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  muscle_group text not null check (muscle_group in ('chest','back','shoulders','biceps','triceps','forearms','abs','quads','hamstrings','glutes','calves','cardio')),
  secondary_muscles text[] not null default '{}',
  equipment text not null default 'other' check (equipment in ('barbell','dumbbell','machine','cable','bodyweight','kettlebell','band','other')),
  image_url text,
  instructions text,
  is_custom boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.workout_templates (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  weekdays int[] not null default '{}', -- 0 = Sunday .. 6 = Saturday
  color text not null default '#ef4444',
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.template_exercises (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  exercise_id text not null,
  sort_order int not null default 0,
  target_sets int not null default 3 check (target_sets between 1 and 20),
  target_reps int not null default 10 check (target_reps between 1 and 100),
  target_weight numeric(6,2) check (target_weight is null or target_weight between 0 and 1000),
  rest_sec int not null default 90 check (rest_sec between 0 and 900),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.workouts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references public.workout_templates(id) on delete set null,
  title text not null default '',
  workout_date date not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.workout_sets (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise_id text not null,
  exercise_order int not null default 0,
  set_no int not null default 1,
  reps int not null default 0 check (reps between 0 and 200),
  weight_kg numeric(6,2) not null default 0 check (weight_kg between 0 and 1000),
  rest_sec int not null default 90 check (rest_sec between 0 and 900),
  rpe numeric(3,1) check (rpe is null or rpe between 1 and 10),
  done boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- one row per (user, exercise, type); id is derived from those so two devices converge
create table if not exists public.personal_records (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null,
  type text not null check (type in ('max_weight','est_1rm','max_reps','max_volume')),
  value numeric(8,2) not null,
  achieved_at date not null,
  set_id uuid,
  workout_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, exercise_id, type)
);

create index if not exists workout_sets_workout on public.workout_sets(workout_id);
create index if not exists workouts_date on public.workouts(user_id, workout_date);

do $$
declare t text;
begin
  foreach t in array array['exercises','workout_templates','template_exercises','workouts','workout_sets','personal_records']
  loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('create index if not exists %I_user_updated on public.%I(user_id, updated_at)', t, t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;
