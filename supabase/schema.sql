-- ===========================================================================
-- Let's Battle — schema
--
-- Run this in the Supabase SQL editor (Dashboard -> SQL -> New query).
-- It is idempotent: safe to re-run over an existing database to pick up the
-- password-protection changes without losing any tournaments.
-- ===========================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists tournaments (
  id                uuid primary key,
  name              text not null,
  sport             text not null,
  format            text not null check (format in (
                      'single_elimination',
                      'double_elimination',
                      'round_robin',
                      'groups_knockout'
                    )),
  participant_count integer not null,
  group_count       integer not null default 0,
  advance_per_group integer not null default 0,
  status            text not null default 'active' check (status in ('active', 'complete')),
  champion_id       uuid,
  created_at        timestamptz not null default now()
);

create table if not exists participants (
  id            uuid primary key,
  tournament_id uuid not null references tournaments (id) on delete cascade,
  name          text not null,
  seed          integer not null,
  group_name    text
);

create table if not exists matches (
  id            uuid primary key,
  tournament_id uuid not null references tournaments (id) on delete cascade,
  bracket       text not null check (bracket in ('winners', 'losers', 'grand_final', 'group', 'league')),
  round         integer not null,
  slot          integer not null,
  round_label   text not null default '',
  group_name    text,

  home_id       uuid,
  away_id       uuid,
  home_source   jsonb,
  away_source   jsonb,

  home_score    integer,
  away_score    integer,

  status        text not null default 'pending' check (status in ('pending', 'ready', 'complete', 'void')),
  winner_id     uuid,
  loser_id      uuid,

  win_to_match  uuid,
  win_to_slot   text check (win_to_slot in ('home', 'away')),
  lose_to_match uuid,
  lose_to_slot  text check (lose_to_slot in ('home', 'away')),

  played_at     timestamptz
);

-- ---------------------------------------------------------------------------
-- Password protection
--
-- `password_hash` holds a bcrypt digest and is NEVER granted to clients — the
-- browser only ever sees the generated `is_protected` flag, which is enough to
-- draw a padlock. Everything that could expose a protected tournament's
-- contents goes through the SECURITY DEFINER functions below, so the check
-- happens inside Postgres rather than in React where it could be skipped.
-- ---------------------------------------------------------------------------

alter table tournaments add column if not exists password_hash text;

alter table tournaments drop column if exists is_protected;
alter table tournaments add column is_protected boolean
  generated always as (password_hash is not null) stored;

create index if not exists participants_tournament_idx on participants (tournament_id);
create index if not exists matches_tournament_idx on matches (tournament_id);
create index if not exists tournaments_created_idx on tournaments (created_at desc);

-- ---------------------------------------------------------------------------
-- Guard
-- ---------------------------------------------------------------------------

create or replace function app_assert_access(p_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  stored text;
begin
  -- `FOUND` is the only reliable "did a row match" signal here: SELECT INTO
  -- sets its targets to NULL when nothing matches, so testing the selected
  -- value cannot distinguish "no such tournament" from "no password set".
  select password_hash into stored from tournaments where id = p_id;

  if not found then
    raise exception 'TOURNAMENT_NOT_FOUND';
  end if;

  -- open tournament: no password was ever set
  if stored is null then
    return;
  end if;

  if p_password is null
     or p_password = ''
     or stored <> extensions.crypt(p_password, stored) then
    raise exception 'WRONG_PASSWORD';
  end if;
end;
$$;

create or replace function app_hash_password(p_password text)
returns text
language sql
immutable
security definer
set search_path = public, extensions
as $$
  select case
    when p_password is null or length(trim(p_password)) = 0 then null
    else extensions.crypt(p_password, extensions.gen_salt('bf', 10))
  end;
$$;

-- ---------------------------------------------------------------------------
-- Read
-- ---------------------------------------------------------------------------

create or replace function fetch_tournament(p_id uuid, p_password text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform app_assert_access(p_id, p_password);

  return jsonb_build_object(
    'tournament', (
      select to_jsonb(t) - 'password_hash'
      from tournaments t where t.id = p_id
    ),
    'participants', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.seed)
      from participants p where p.tournament_id = p_id
    ), '[]'::jsonb),
    'matches', coalesce((
      select jsonb_agg(to_jsonb(m))
      from matches m where m.tournament_id = p_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Write
-- ---------------------------------------------------------------------------

create or replace function create_tournament(p_payload jsonb, p_password text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  t jsonb := p_payload -> 'tournament';
begin
  insert into tournaments (
    id, name, sport, format, participant_count, group_count,
    advance_per_group, status, champion_id, created_at, password_hash
  ) values (
    (t ->> 'id')::uuid,
    t ->> 'name',
    t ->> 'sport',
    t ->> 'format',
    (t ->> 'participant_count')::integer,
    coalesce((t ->> 'group_count')::integer, 0),
    coalesce((t ->> 'advance_per_group')::integer, 0),
    coalesce(t ->> 'status', 'active'),
    nullif(t ->> 'champion_id', '')::uuid,
    coalesce((t ->> 'created_at')::timestamptz, now()),
    app_hash_password(p_password)
  );

  insert into participants
  select * from jsonb_populate_recordset(null::participants, p_payload -> 'participants');

  insert into matches
  select * from jsonb_populate_recordset(null::matches, p_payload -> 'matches');
end;
$$;

create or replace function save_tournament(
  p_id       uuid,
  p_password text,
  p_status   text,
  p_champion uuid,
  p_matches  jsonb
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform app_assert_access(p_id, p_password);

  -- the match set is replaced wholesale below, so an empty or malformed
  -- payload would silently erase the fixture list
  if p_matches is null
     or jsonb_typeof(p_matches) <> 'array'
     or jsonb_array_length(p_matches) = 0 then
    raise exception 'EMPTY_MATCH_PAYLOAD';
  end if;

  -- reject a payload that tries to smuggle rows into another tournament
  if exists (
    select 1
    from jsonb_populate_recordset(null::matches, p_matches) m
    where m.tournament_id is distinct from p_id
  ) then
    raise exception 'MATCH_TOURNAMENT_MISMATCH';
  end if;

  update tournaments
     set status = coalesce(p_status, status),
         champion_id = p_champion
   where id = p_id;

  -- propagation can rewrite many rows at once, so the match set is replaced
  -- wholesale; the function body is a single transaction
  delete from matches where tournament_id = p_id;
  insert into matches
  select * from jsonb_populate_recordset(null::matches, p_matches);
end;
$$;

create or replace function delete_tournament(p_id uuid, p_password text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform app_assert_access(p_id, p_password);
  delete from tournaments where id = p_id; -- participants/matches cascade
end;
$$;

-- Add, change or remove a password after the fact. Removing or replacing one
-- still requires the current password.
create or replace function set_tournament_password(
  p_id       uuid,
  p_current  text,
  p_new      text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform app_assert_access(p_id, p_current);
  update tournaments set password_hash = app_hash_password(p_new) where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
--
-- Clients get column-scoped SELECT on `tournaments` only — enough to list them
-- and show a padlock, never enough to read `password_hash`. Participants and
-- matches are not reachable directly at all; the functions above are the only
-- way in, and each one calls the guard first.
-- ---------------------------------------------------------------------------

alter table tournaments  enable row level security;
alter table participants enable row level security;
alter table matches      enable row level security;

drop policy if exists "open access" on tournaments;
drop policy if exists "open access" on participants;
drop policy if exists "open access" on matches;
drop policy if exists "list tournaments" on tournaments;

create policy "list tournaments" on tournaments for select using (true);

revoke all on tournaments  from public, anon, authenticated;
revoke all on participants from public, anon, authenticated;
revoke all on matches      from public, anon, authenticated;

grant select (
  id, name, sport, format, participant_count, group_count,
  advance_per_group, status, champion_id, created_at, is_protected
) on tournaments to anon, authenticated;

-- Postgres grants EXECUTE to PUBLIC on every new function, so each one has to
-- be revoked from PUBLIC first or the guard helpers stay callable by anyone.
revoke all on function app_assert_access(uuid, text)                   from public;
revoke all on function app_hash_password(text)                         from public;
revoke all on function fetch_tournament(uuid, text)                    from public;
revoke all on function create_tournament(jsonb, text)                  from public;
revoke all on function save_tournament(uuid, text, text, uuid, jsonb)  from public;
revoke all on function delete_tournament(uuid, text)                   from public;
revoke all on function set_tournament_password(uuid, text, text)       from public;

grant execute on function fetch_tournament(uuid, text)                   to anon, authenticated;
grant execute on function create_tournament(jsonb, text)                 to anon, authenticated;
grant execute on function save_tournament(uuid, text, text, uuid, jsonb) to anon, authenticated;
grant execute on function delete_tournament(uuid, text)                  to anon, authenticated;
grant execute on function set_tournament_password(uuid, text, text)      to anon, authenticated;

-- ===========================================================================
-- Still worth knowing
--
-- * Tournaments with NO password stay fully open to anyone with the anon key —
--   that is what keeps the app usable without sign-in. The password is what
--   makes an individual tournament private.
-- * Because there are no user accounts, whoever reaches an *unlocked*
--   tournament can also put a password on it. Set the password when you create
--   the tournament if that matters to you.
-- * Names and formats of protected tournaments remain visible in the listing;
--   only the contents (entrants, fixtures, scores) and any change to them are
--   gated. Do not put secrets in a tournament's title.
-- * There is no rate limiting on password attempts. For a small private
--   scoreboard that is fine; if this becomes public, put a check in front of
--   `fetch_tournament` or move auth to Supabase Auth proper.
-- ===========================================================================
