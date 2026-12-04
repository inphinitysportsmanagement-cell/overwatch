-- JNMC accounts: run this once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run again (it skips what already exists).

-- 1. One row per signed-up person (Supabase keeps the login itself in auth.users).
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  created_at timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);

-- 2. One row each time a signed-in person opens a story.
create table if not exists public.reads (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  link       text not null,
  title      text,
  source     text,
  lean       text,
  read_at    timestamptz not null default now()
);
create index if not exists reads_user_idx on public.reads (user_id, read_at desc);
create index if not exists reads_link_idx on public.reads (link);

-- 3. Make a profile automatically when someone signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Privacy rules: a visitor can only see and change their OWN rows. Nobody can read anyone else's.
--    (You, the owner, see everything in the Supabase dashboard, which bypasses these rules.)
alter table public.profiles enable row level security;
alter table public.reads    enable row level security;

drop policy if exists "own profile: read"   on public.profiles;
drop policy if exists "own profile: update" on public.profiles;
create policy "own profile: read"   on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile: update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "own reads: add"  on public.reads;
drop policy if exists "own reads: read" on public.reads;
create policy "own reads: add"  on public.reads for insert to authenticated with check (user_id = auth.uid());
create policy "own reads: read" on public.reads for select to authenticated using (user_id = auth.uid());

-- 5. Owner-only reports. They live in a separate "admin" schema the website can't reach.
--    Look at them in Supabase → Table Editor → schema dropdown → admin
--    (or SQL Editor: select * from admin.users;).
create schema if not exists admin;
revoke all on schema admin from anon, authenticated;

create or replace view admin.users as
  select p.email, p.created_at as signed_up, p.last_seen,
         count(r.id) as stories_read, max(r.read_at) as last_read
  from public.profiles p left join public.reads r on r.user_id = p.id
  group by p.id order by p.created_at desc;

create or replace view admin.top_stories as
  select title, source, lean, count(*) as reads, count(distinct user_id) as readers, max(read_at) as last_read
  from public.reads
  where read_at > now() - interval '7 days'
  group by title, source, lean order by reads desc limit 100;

create or replace view admin.signups_by_day as
  select date_trunc('day', created_at)::date as day, count(*) as signups
  from public.profiles group by 1 order by 1 desc;
