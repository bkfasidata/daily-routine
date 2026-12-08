-- LifeUp phase 3: full notes (folders, tags, links, attachments) + reading tracker

-- ---------- notes ----------
alter table public.notes add column if not exists tags text[] not null default '{}';

create table if not exists public.note_folders (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  color text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- a note linked to a task, a book (or later an English lesson)
create table if not exists public.note_links (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  target_type text not null check (target_type in ('task','book','lesson')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (note_id, target_type, target_id)
);

-- file metadata; the bytes live in the private Storage bucket "attachments" under <user_id>/<id>
create table if not exists public.attachments (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid references public.notes(id) on delete cascade,
  name text not null,
  mime text not null,
  size int not null check (size between 0 and 26214400),
  kind text not null default 'file' check (kind in ('image','audio','file')),
  storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------- reading ----------
create table if not exists public.books (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  authors text,
  isbn text,
  ol_key text,
  cover_url text,
  total_pages int check (total_pages is null or total_pages between 1 and 20000),
  current_page int not null default 0 check (current_page >= 0),
  status text not null default 'want' check (status in ('want','reading','read')),
  rating int check (rating between 1 and 5),
  review text,
  started_at date,
  finished_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.reading_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  session_date date not null,
  start_page int not null default 0,
  end_page int not null default 0,
  pages int not null default 0 check (pages >= 0),
  minutes int not null default 0 check (minutes between 0 and 1440),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.book_quotes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  text text not null,
  page int,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.book_notes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  chapter text not null default '',
  content_md text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- goals can now track reading
alter table public.goals drop constraint if exists goals_metric_check;
alter table public.goals add constraint goals_metric_check
  check (metric in ('xp','tasks_done','habit_checkins','minutes_gym','minutes_reading','minutes_english','books_finished','pages_read'));

do $$
declare t text;
begin
  foreach t in array array['note_folders','note_links','attachments','books','reading_sessions','book_quotes','book_notes']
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

-- ---------- storage: private bucket, each user only touches <their id>/... ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 26214400)
on conflict (id) do nothing;

drop policy if exists "attachments own folder read" on storage.objects;
create policy "attachments own folder read" on storage.objects for select
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "attachments own folder write" on storage.objects;
create policy "attachments own folder write" on storage.objects for insert
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "attachments own folder delete" on storage.objects;
create policy "attachments own folder delete" on storage.objects for delete
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
