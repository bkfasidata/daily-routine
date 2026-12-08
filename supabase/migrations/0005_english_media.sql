-- LifeUp phase 6: English media (YouTube videos, podcast episodes) and AI tutor conversations.
-- Only references and the learner's own data are stored: links, titles, playback position, transcripts the
-- learner pasted, notes and chat history. Video/audio files are never copied.

create table if not exists public.en_podcast_feeds (
  id uuid primary key,              -- uuidv5(user | "pf|" + url)
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (url ~ '^https?://'),
  title text not null default '',
  image text,
  description text,
  last_fetched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, url)
);

create table if not exists public.en_media (
  id uuid primary key,              -- uuidv5(user | "med|" + kind + "|" + external key)
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('video','episode')),
  external_key text not null,       -- YouTube video id, or episode guid / audio url
  url text not null check (url ~ '^https?://'),
  audio_url text check (audio_url is null or audio_url ~ '^https?://'),
  feed_url text,
  title text not null default '',
  source text,                      -- channel or podcast name
  thumbnail text,
  published_at timestamptz,
  duration_sec int,
  position_sec int not null default 0,
  seconds_listened int not null default 0,
  transcript text,
  notes text,
  level text check (level is null or level in ('A2','B1','B2','C1','C2')),
  status text not null default 'saved' check (status in ('saved','in_progress','done')),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, kind, external_key)
);

create table if not exists public.en_tutor_chats (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  scenario text not null default 'free',
  level text check (level is null or level in ('A2','B1','B2','C1','C2')),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

do $$
declare t text;
begin
  foreach t in array array['en_podcast_feeds','en_media','en_tutor_chats']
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
