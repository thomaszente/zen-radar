-- MY WORLD / TASTE DNA — shared personal-intelligence layer for every ZENTE'S WORLD app.
-- Additive only. Tenant-ready: every row has owner_id = auth.uid(); today access also requires is_owner()
-- (drop that clause per table when the product opens to other users).

create table if not exists public.td_entities (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  kind        text not null,          -- artist | genre | label | venue | promoter | brand | festival | community | person | city | interest | goal | experience | account
  name        text not null,
  norm        text not null,          -- normalized name for matching
  relation    text default 'favorite',-- favorite | follow | collaborator | friend | network | booking_target | media | industry | live | frequent | visit | played | attended | scene
  weight      smallint default 3 check (weight between -5 and 5),  -- how much it should pull recommendations (negative = avoid)
  status      text default 'active',  -- active | suggested | muted
  city        text default '',
  handle      text default '',        -- e.g. @instagram
  url         text default '',
  tags        text[] default '{}',
  notes       text default '',
  sources     jsonb default '[]'::jsonb, -- [{source, ref, at}] provenance
  edited      boolean default false,  -- true once Thomas edits it (imports never overwrite his edits)
  data        jsonb default '{}'::jsonb,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  unique (owner_id, kind, norm)
);
create index if not exists td_entities_kind on public.td_entities(owner_id, kind);

create table if not exists public.td_trips (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  city        text not null,
  city_id     text references public.zr_cities(id) on delete set null,
  country     text default '',
  lat double precision, lng double precision,
  starts_on   date not null,
  ends_on     date not null,
  purpose     text default '',        -- gig | personal | festival | business
  status      text default 'planned', -- planned | suggested (detected, unconfirmed) | done
  source      text default 'manual',
  ref         text default '',        -- e.g. Google Calendar event id
  notes       text default '',
  created_at  timestamptz default now(),
  unique (owner_id, source, ref)
);

create table if not exists public.td_profile (
  owner_id    uuid primary key default auth.uid(),
  data        jsonb default '{}'::jsonb,   -- category weights, mode settings, home city…
  updated_at  timestamptz default now()
);

create table if not exists public.td_connections (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  provider    text not null,          -- spotify | google | zen-scout | instagram-file | spotify-file | csv | whatsapp-file …
  account     text default '',
  status      text default 'connected',
  scopes      text default '',
  secret_enc  text default '',        -- AES-GCM encrypted tokens (server key); never usable from the browser
  stats       jsonb default '{}'::jsonb,
  last_sync_at timestamptz,
  last_error  text default '',
  created_at  timestamptz default now(),
  unique (owner_id, provider, account)
);

create table if not exists public.td_feedback (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  event_id    text,
  signal      text not null,          -- more | less | great | not_my_sound | too_far | too_pricey | already_knew
  reason      text default '',
  data        jsonb default '{}'::jsonb,
  created_at  timestamptz default now()
);

create table if not exists public.td_imports (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  source      text not null,
  added       integer default 0,
  updated     integer default 0,
  summary     jsonb default '{}'::jsonb,
  created_at  timestamptz default now()
);

do $$ declare t text; begin
  foreach t in array array['td_entities','td_trips','td_profile','td_connections','td_feedback','td_imports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (owner_id = (select auth.uid()) and (select public.is_owner())) with check (owner_id = (select auth.uid()) and (select public.is_owner()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
