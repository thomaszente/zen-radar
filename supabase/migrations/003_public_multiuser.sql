-- ZEN RADAR public V1 — multi-user. NOT APPLIED YET: waits for Thomas's database decision
-- (new Supabase project vs. same project with strict separation). Written to work in either:
-- in a fresh project, run 001_zen_radar.sql first and define is_owner() (see bottom).
-- Events are pulled only from event sites/APIs; users never write events.

-- Profiles (public-facing minimum: name, handle, home city). Created on sign-up by trigger.
create table if not exists public.zr_profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  display_name text default '',
  handle      text unique,
  home_city   text references public.zr_cities(id) on delete set null,
  prefs       jsonb default '{}'::jsonb,   -- taste: category & genre weights (same shape as MyWorld profile)
  onboarded   boolean default false,
  created_at  timestamptz default now()
);
create or replace function public.zr_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.zr_profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))) on conflict do nothing; return new; end $$;
drop trigger if exists zr_on_signup on auth.users;
create trigger zr_on_signup after insert on auth.users for each row execute function public.zr_new_user();

-- Per-user marks and follows (the single-owner zr_marks / zr_follows stay for the owner's history)
create table if not exists public.zr_user_marks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event_id text not null references public.zr_events(id) on delete cascade,
  state text default '', saved boolean default false, hidden boolean default false, note text default '',
  updated_at timestamptz default now(), primary key (user_id, event_id)
);
create table if not exists public.zr_user_follows (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null, name text not null, norm text not null, weight smallint default 4,
  created_at timestamptz default now(), primary key (user_id, kind, norm)
);

-- Shared lists
create table if not exists public.zr_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null, emoji text default '✦', city_id text references public.zr_cities(id) on delete set null,
  share_code text unique default encode(extensions.gen_random_bytes(8), 'hex'),
  visibility text default 'link',           -- private | link (anyone with the link can join)
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create table if not exists public.zr_list_members (
  list_id uuid references public.zr_lists(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text default 'editor', joined_at timestamptz default now(), primary key (list_id, user_id)
);
create table if not exists public.zr_list_items (
  list_id uuid references public.zr_lists(id) on delete cascade,
  event_id text references public.zr_events(id) on delete cascade,
  added_by uuid default auth.uid() references auth.users(id) on delete set null,
  note text default '', votes uuid[] default '{}', added_at timestamptz default now(), primary key (list_id, event_id)
);

create or replace function public.zr_is_member(l uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from zr_lists where id = l and owner_id = auth.uid()) or exists (select 1 from zr_list_members where list_id = l and user_id = auth.uid()) $$;
-- Join a list through its share link
create or replace function public.zr_join_list(code text) returns uuid language plpgsql security definer set search_path = public as $$
declare l uuid; begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select id into l from zr_lists where share_code = code and visibility = 'link'; if l is null then raise exception 'list not found'; end if;
  insert into zr_list_members (list_id, user_id) values (l, auth.uid()) on conflict do nothing; return l; end $$;
-- Toggle my vote on a list item
create or replace function public.zr_vote(l uuid, e text) returns void language plpgsql security definer set search_path = public as $$
begin if not zr_is_member(l) then raise exception 'not a member'; end if;
  update zr_list_items set votes = case when auth.uid() = any(votes) then array_remove(votes, auth.uid()) else array_append(votes, auth.uid()) end where list_id = l and event_id = e; end $$;

-- ---------- RLS ----------
alter table public.zr_profiles enable row level security;
alter table public.zr_user_marks enable row level security;
alter table public.zr_user_follows enable row level security;
alter table public.zr_lists enable row level security;
alter table public.zr_list_members enable row level security;
alter table public.zr_list_items enable row level security;

-- Events & cities: readable by everyone (that's the product); only the owner/server writes them.
drop policy if exists owner_all on public.zr_events;
drop policy if exists events_read on public.zr_events;
drop policy if exists events_write on public.zr_events;
create policy events_read on public.zr_events for select using (true);
create policy events_write on public.zr_events for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));
drop policy if exists owner_all on public.zr_cities;
drop policy if exists cities_read on public.zr_cities;
drop policy if exists cities_write on public.zr_cities;
create policy cities_read on public.zr_cities for select using (true);
create policy cities_write on public.zr_cities for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));
-- zr_sources, zr_runs, zr_marks, zr_follows, zr_settings and all td_* stay owner-only (unchanged).

create policy profiles_read on public.zr_profiles for select to authenticated using (true);
create policy profiles_own on public.zr_profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy marks_own on public.zr_user_marks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy follows_own on public.zr_user_follows for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy lists_read on public.zr_lists for select to authenticated using (owner_id = (select auth.uid()) or public.zr_is_member(id));
create policy lists_own on public.zr_lists for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy members_read on public.zr_list_members for select to authenticated using (public.zr_is_member(list_id));
create policy members_leave on public.zr_list_members for delete to authenticated using (user_id = (select auth.uid()) or exists (select 1 from public.zr_lists l where l.id = list_id and l.owner_id = (select auth.uid())));
create policy items_read on public.zr_list_items for select to authenticated using (public.zr_is_member(list_id));
create policy items_add on public.zr_list_items for insert to authenticated with check (public.zr_is_member(list_id) and added_by = (select auth.uid()));
create policy items_remove on public.zr_list_items for delete to authenticated using (public.zr_is_member(list_id));
revoke all on public.zr_profiles, public.zr_user_marks, public.zr_user_follows, public.zr_lists, public.zr_list_members, public.zr_list_items from anon;

-- Fresh-project only: owner check used by the policies above (edit the email).
-- create or replace function public.is_owner() returns boolean language sql stable as $$ select coalesce(auth.jwt()->>'email','') = 'OWNER_EMAIL_HERE' and coalesce((auth.jwt()->>'email_verified')::boolean, true) $$;
