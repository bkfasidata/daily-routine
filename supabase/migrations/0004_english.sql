-- LifeUp phase 5: English learning (per-user progress, attempts, placement, FSRS flashcards)
-- Course content (levels → units → chapters → lessons → exercises, vocabulary, placement bank) is LifeUp's
-- own material shipped with the app (src/features/english/content). Rows here reference it by text id.

create table if not exists public.en_progress (
  id uuid primary key,              -- uuidv5(user | "enp|" + lesson_id)
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  status text not null default 'started' check (status in ('started','completed')),
  best_score numeric(5,2) not null default 0 check (best_score between 0 and 100),
  last_score numeric(5,2) not null default 0 check (last_score between 0 and 100),
  attempts int not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, lesson_id)
);

create table if not exists public.en_attempts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  exercise_id text not null,
  exercise_type text not null,
  correct boolean not null,
  score numeric(5,2) not null default 0,
  answer jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.en_placement_results (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  level text not null check (level in ('B1','B2','C1','C2')),
  correct int not null default 0,
  total int not null default 0,
  details jsonb,
  taken_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.flashcards (
  id uuid primary key,              -- uuidv5(user | "fc|" + word_id) for vocabulary words, random for custom cards
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text,
  front text not null check (char_length(front) between 1 and 300),
  back text not null default '',
  ipa text,
  example text,
  source_type text not null default 'manual' check (source_type in ('vocab','lesson','manual','video','podcast','reading')),
  source_ref text,
  due timestamptz not null,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days int not null default 0,
  scheduled_days int not null default 0,
  learning_steps int not null default 0,
  reps int not null default 0,
  lapses int not null default 0,
  state int not null default 0 check (state between 0 and 3),
  last_review timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.flashcard_reviews (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  flashcard_id uuid not null references public.flashcards(id) on delete cascade,
  rating int not null check (rating between 1 and 4),
  state int not null,
  reviewed_at timestamptz not null,
  elapsed_days int not null default 0,
  scheduled_days int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists flashcards_due on public.flashcards(user_id, due);
create index if not exists en_attempts_lesson on public.en_attempts(user_id, lesson_id);

-- goals can track learned words
alter table public.goals drop constraint if exists goals_metric_check;
alter table public.goals add constraint goals_metric_check
  check (metric in ('xp','tasks_done','habit_checkins','minutes_gym','minutes_reading','minutes_english','books_finished','pages_read','words_learned','lessons_done'));

do $$
declare t text;
begin
  foreach t in array array['en_progress','en_attempts','en_placement_results','flashcards','flashcard_reviews']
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
