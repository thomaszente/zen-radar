-- ZEN RADAR — Discover Your World. V1 schema.
-- Lives in the ZENTE'S WORLD Supabase project alongside the other apps (projects/docs, portal_*, zv_*).
-- Additive only: creates zr_* tables, touches nothing else. Owner-only via the existing is_owner().

create table if not exists public.zr_cities (
  id          text primary key,                 -- slug, e.g. 'austin'
  name        text not null,
  region      text default '',
  country     text default '',
  lat         double precision not null,
  lng         double precision not null,
  tz          text default 'UTC',
  radius_km   integer default 40,
  followed    boolean default true,
  sort        integer default 100,
  data        jsonb default '{}'::jsonb,
  owner_id    uuid default auth.uid(),
  created_at  timestamptz default now()
);

create table if not exists public.zr_sources (
  id           uuid primary key default gen_random_uuid(),
  city_id      text references public.zr_cities(id) on delete cascade, -- null = global (e.g. followed-artist feeds)
  name         text not null,
  kind         text not null,                   -- ticketmaster | bandsintown | ics | jsonld | eventbrite | partner | manual
  url          text default '',
  config       jsonb default '{}'::jsonb,       -- per-kind options (keywords, organizer id, official flag…)
  official     boolean default false,           -- events from here count as verified
  enabled      boolean default false,
  status       text default 'idle',             -- idle | ok | error | needs_credentials | needs_url | needs_permission
  notes        text default '',
  last_run_at  timestamptz,
  last_ok_at   timestamptz,
  last_error   text default '',
  last_count   integer default 0,
  runs_ok      integer default 0,
  owner_id     uuid default auth.uid(),
  created_at   timestamptz default now()
);
create index if not exists zr_sources_city on public.zr_sources(city_id);

create table if not exists public.zr_events (
  id               text primary key,            -- stable dedupe id
  city_id          text references public.zr_cities(id) on delete set null,
  title            text not null,
  starts_at        timestamptz,
  ends_at          timestamptz,
  local_date       date not null,
  local_time       text default '',             -- 'HH:MM' in the event's own timezone
  all_day          boolean default false,
  venue_name       text default '',
  venue_address    text default '',
  locality         text default '',             -- city name as the source reported it
  lat              double precision,
  lng              double precision,
  artists          text[] default '{}',
  organizers       text[] default '{}',
  description      text default '',
  image_url        text default '',
  price_min        numeric,
  price_max        numeric,
  currency         text default '',
  price_text       text default '',
  ticket_url       text default '',
  event_url        text default '',
  on_sale_at       timestamptz,
  categories       text[] default '{}',
  genres           text[] default '{}',
  status           text default 'scheduled',    -- scheduled | cancelled | postponed | rescheduled | unlisted
  verification     text default 'needs_confirmation', -- verified | needs_confirmation
  sources          jsonb default '[]'::jsonb,   -- [{source_id,kind,name,url,external_id,seen_at,miss}]
  changes          jsonb default '[]'::jsonb,   -- [{at,field,from,to,source}]
  is_new           boolean default false,       -- newly announced (not part of a source's first sweep)
  first_seen_at    timestamptz default now(),
  last_seen_at     timestamptz default now(),
  last_verified_at timestamptz,
  data             jsonb default '{}'::jsonb,
  owner_id         uuid default auth.uid(),
  updated_at       timestamptz default now()
);
create index if not exists zr_events_city_date on public.zr_events(city_id, local_date);
create index if not exists zr_events_date on public.zr_events(local_date);

create table if not exists public.zr_marks (            -- my relationship to an event
  event_id    text primary key references public.zr_events(id) on delete cascade,
  state       text default '',                  -- '' | interested | attending | not_interested
  saved       boolean default false,
  hidden      boolean default false,
  classes     text[] default '{}',              -- my own classifications (Networking Opportunity…)
  note        text default '',
  agenda_id   text default '',                  -- id in ZENTE'S WORLD agenda (docs 'events') once sent
  owner_id    uuid default auth.uid(),
  updated_at  timestamptz default now()
);

create table if not exists public.zr_follows (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,                    -- artist | venue | promoter | brand
  name        text not null,
  norm        text not null,
  data        jsonb default '{}'::jsonb,
  owner_id    uuid default auth.uid(),
  created_at  timestamptz default now(),
  unique (kind, norm)
);

create table if not exists public.zr_settings (
  id          text primary key,                 -- 'prefs'
  data        jsonb default '{}'::jsonb,
  owner_id    uuid default auth.uid(),
  updated_at  timestamptz default now()
);

create table if not exists public.zr_runs (
  id           uuid primary key default gen_random_uuid(),
  trigger      text default 'manual',           -- manual | cron
  started_at   timestamptz default now(),
  finished_at  timestamptz,
  results      jsonb default '[]'::jsonb,
  new_count    integer default 0,
  changed_count integer default 0,
  owner_id     uuid default auth.uid()
);

do $$ declare t text; begin
  foreach t in array array['zr_cities','zr_sources','zr_events','zr_marks','zr_follows','zr_settings','zr_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all using ((select public.is_owner())) with check ((select public.is_owner()))', t);
  end loop;
end $$;

-- ---------- seed: three starting cities ----------
insert into public.zr_cities (id, name, region, country, lat, lng, tz, sort) values
  ('austin', 'Austin', 'Texas', 'United States', 30.2672, -97.7431, 'America/Chicago', 10),
  ('miami',  'Miami',  'Florida', 'United States', 25.7617, -80.1918, 'America/New_York', 20),
  ('nyc',    'New York City', 'New York', 'United States', 40.7128, -74.0060, 'America/New_York', 30)
on conflict (id) do nothing;

-- ---------- seed: source directory (no events are seeded — everything comes from real sources) ----------
do $seed$ begin
if not exists (select 1 from public.zr_sources) then
insert into public.zr_sources (city_id, name, kind, official, enabled, status, config, notes) values
  ('austin', 'Ticketmaster · Austin', 'ticketmaster', true, true, 'needs_credentials', '{"radius_miles":30}', 'Official Discovery API. Add TICKETMASTER_API_KEY on Vercel.'),
  ('miami',  'Ticketmaster · Miami',  'ticketmaster', true, true, 'needs_credentials', '{"radius_miles":30}', 'Official Discovery API. Add TICKETMASTER_API_KEY on Vercel.'),
  ('nyc',    'Ticketmaster · New York City', 'ticketmaster', true, true, 'needs_credentials', '{"radius_miles":25}', 'Official Discovery API. Add TICKETMASTER_API_KEY on Vercel.'),
  (null,     'Bandsintown · artists I follow', 'bandsintown', true, true, 'needs_credentials', '{}', 'Tour dates for every artist you follow, anywhere in the world. Add BANDSINTOWN_APP_ID on Vercel.'),
  (null,     'Resident Advisor', 'partner', false, false, 'needs_permission', '{}', 'No public API. Ask RA for partner access; meanwhile paste RA event links with "Add from link".'),
  (null,     'DICE', 'partner', false, false, 'needs_permission', '{}', 'Partner API only (for promoters/venues). Paste DICE links with "Add from link".'),
  (null,     'POSH', 'partner', false, false, 'needs_permission', '{}', 'No public API. Paste POSH links with "Add from link".'),
  (null,     'Songkick', 'partner', false, false, 'needs_permission', '{}', 'API closed to new apps; requires a licensing agreement.'),
  (null,     'Meetup', 'partner', false, false, 'needs_permission', '{}', 'GraphQL API needs Meetup Pro + OAuth. Group iCal feeds can be added as ICS sources.'),
  (null,     'Luma calendars', 'partner', false, false, 'needs_url', '{}', 'Any public Luma calendar has an iCal link — add it per city as an ICS source.'),
  (null,     'Eventbrite organizers', 'partner', false, false, 'needs_credentials', '{}', 'Public search was retired. Add EVENTBRITE_TOKEN, then add organizers you care about as Eventbrite sources.'),
  ('austin', 'DO512', 'partner', false, false, 'needs_permission', '{}', 'No public API. Paste DO512 links with "Add from link".');

-- Venue candidates: names only. Add each venue's official calendar URL (ICS or events page) to switch it on.
insert into public.zr_sources (city_id, name, kind, official, enabled, status, notes) values
  ('austin', 'NOWHERE', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('austin', 'Kingdom', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('austin', 'Concourse Project', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('austin', 'The Far Out Lounge', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('miami', 'Club Space', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('miami', 'Factory Town', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('miami', 'Floyd', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('nyc', 'Nowadays', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('nyc', 'Good Room', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('nyc', 'Public Records', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('nyc', 'Elsewhere', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL'),
  ('nyc', 'Knockdown Center', 'jsonld', true, false, 'needs_url', 'Venue candidate — add official calendar URL');
end if;
end $seed$;
