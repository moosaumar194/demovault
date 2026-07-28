-- DemoVault schema
-- Run this in the Supabase Dashboard -> SQL Editor -> New query -> Run.

create table if not exists public.demos (
  id            uuid        primary key default gen_random_uuid(),
  slug          text        not null unique,
  html_content  text        not null,
  client_name   text        not null,
  expiry_date   timestamptz not null,
  -- MVP: stored as plain text, per spec. See README "Known limitations".
  password_hash text,
  view_count    int         not null default 0,
  creator_id    text        not null,
  created_at    timestamptz not null default now()
);

-- Slug is the public lookup key; creator_id backs the dashboard listing.
create index if not exists demos_slug_idx       on public.demos (slug);
create index if not exists demos_creator_id_idx on public.demos (creator_id, created_at desc);

-- Row Level Security is ON with no public policies, so the anon/public key can
-- read nothing. All access goes through this app's API routes, which use the
-- service_role key and therefore bypass RLS. This is what keeps a leaked
-- creator_id from being usable directly against the Supabase REST endpoint.
alter table public.demos enable row level security;

-- ---------------------------------------------------------------------------
-- Pro subscriptions (Gumroad)
-- ---------------------------------------------------------------------------
-- A row exists only once a license has been activated. No row at all means the
-- creator is on the free plan, so `plan` here is effectively always 'pro'.
create table if not exists public.subscriptions (
  id            uuid        primary key default gen_random_uuid(),
  creator_id    text        not null unique,
  license_key   text        not null unique,
  gumroad_email text        not null,
  status        text        not null default 'active',
  plan          text        not null default 'free',
  -- Recheck horizon, not a hard cutoff: once this passes we re-verify against
  -- Gumroad and either extend it or downgrade. Null means a non-recurring
  -- purchase that never needs rechecking.
  expires_at    timestamptz,
  created_at    timestamptz not null default now()
);

create index if not exists subscriptions_creator_id_idx  on public.subscriptions (creator_id);
create index if not exists subscriptions_license_key_idx on public.subscriptions (license_key);

-- Same posture as `demos`: no public policies, all access via the service_role
-- key inside our API routes. A stolen creator_id cannot grant itself Pro.
alter table public.subscriptions enable row level security;

-- ---------------------------------------------------------------------------
-- Lifetime usage counters
-- ---------------------------------------------------------------------------
-- The free ceiling counts demos *ever created*, not demos currently alive.
-- Counting live rows let a free user delete one and immediately create another,
-- looping forever. Deleting a demo never decreases this number.
--
-- `creator_id` is a Supabase auth user id (Google sign-in), not a browser
-- value. That is the other half of the fix: a lifetime counter keyed to
-- localStorage was reset by clearing site data.
create table if not exists public.creator_stats (
  creator_id             text primary key,
  lifetime_demos_created int  not null default 0
);

-- Same posture as the other tables: no public policies, service_role only.
alter table public.creator_stats enable row level security;

-- No backfill. `creator_id` now holds a Supabase auth user id; every row that
-- predates Google sign-in is keyed to a dead localStorage UUID that no account
-- will ever match. Seeding counts from those rows would only create orphaned
-- entries. Old demos keep serving their links until expiry and then age out.

-- Claim one lifetime slot, atomically.
--
-- Returns the new lifetime total, or NULL when the creator is already at
-- `p_limit`. Pass NULL for `p_limit` to mean unlimited (Pro).
--
-- The read and the write have to happen in one statement. Doing "select the
-- count, compare it in JavaScript, then update" lets two requests fired at the
-- same moment both read 4 and both succeed. The `where` clause below is
-- evaluated under the row lock the update itself takes, so the second request
-- sees the first one's write and matches no rows.
create or replace function public.claim_demo_slot(p_creator_id text, p_limit int)
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  new_total int;
begin
  insert into public.creator_stats (creator_id, lifetime_demos_created)
  values (p_creator_id, 0)
  on conflict (creator_id) do nothing;

  update public.creator_stats
     set lifetime_demos_created = lifetime_demos_created + 1
   where creator_id = p_creator_id
     and (p_limit is null or lifetime_demos_created < p_limit)
  returning lifetime_demos_created into new_total;

  return new_total;
end;
$$;

-- Hand a claimed slot back when the demo insert afterwards fails, so a database
-- error does not silently burn one of the creator's five.
create or replace function public.release_demo_slot(p_creator_id text)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  update public.creator_stats
     set lifetime_demos_created = greatest(lifetime_demos_created - 1, 0)
   where creator_id = p_creator_id;
$$;

-- Atomically bump the view counter and return the new value.
-- Doing this in SQL avoids the lost-update race that a read-then-write in JS
-- would have when two viewers open the same demo at once.
create or replace function public.increment_view_count(demo_slug text)
returns int
language sql
volatile
security definer
set search_path = public
as $$
  update public.demos
     set view_count = view_count + 1
   where slug = demo_slug
  returning view_count;
$$;
