-- YumeRO schema. Run once in Supabase Dashboard -> SQL Editor.
-- Security model: anon key is public; Row Level Security below is the real guard.
-- Never expose the service_role key in the browser/Vercel client env.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Membru YumeRO',
  bio text default '',
  avatar_url text default '',
  favorite_anime jsonb not null default '[]'::jsonb, -- [{id,title,poster}] max 5 in app
  created_at timestamptz not null default now()
);

create table if not exists public.watchlist (
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id text not null,
  title text not null,
  poster text,
  status text not null check (status in ('watching','planned','completed','paused','dropped')),
  progress int not null default 0 check (progress >= 0),
  total_episodes int,
  score int check (score between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, anime_id)
);

create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id text not null,
  title text not null,
  rating int not null check (rating between 1 and 10),
  body text default '',
  spoiler boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, anime_id)
);

create table if not exists public.recommendations (
  id bigint generated always as identity primary key,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid references auth.users(id) on delete cascade, -- null = whole community
  anime_id text not null,
  title text not null,
  poster text,
  message text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  anime_id text,
  anime_title text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.watchlist enable row level security;
alter table public.reviews enable row level security;
alter table public.recommendations enable row level security;
alter table public.chat_messages enable row level security;

-- Profiles: everyone can view, only owner can create/edit own.
create policy "profiles read" on public.profiles for select using (true);
create policy "profiles insert own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles update own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Watchlist: public read (see what others watched), owner-only write.
create policy "watchlist read" on public.watchlist for select using (true);
create policy "watchlist write own" on public.watchlist for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Reviews / recommendations / chat: public read, logged-in write own, delete own.
create policy "reviews read" on public.reviews for select using (true);
create policy "reviews write own" on public.reviews for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "recs read" on public.recommendations for select using (true);
create policy "recs insert own" on public.recommendations for insert with check (auth.uid() = from_user);
create policy "recs delete own" on public.recommendations for delete using (auth.uid() = from_user);

create policy "chat read" on public.chat_messages for select using (true);
create policy "chat insert own" on public.chat_messages for insert with check (auth.uid() = user_id);
create policy "chat delete own" on public.chat_messages for delete using (auth.uid() = user_id);

-- Auto-create a profile row when a user signs up (Google OAuth or email code).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), 'Membru YumeRO'),
          coalesce(new.raw_user_meta_data->>'avatar_url', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
