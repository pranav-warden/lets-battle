-- ===========================================================================
-- Let's Battle — schema
-- Run this in the Supabase SQL editor (Dashboard -> SQL -> New query).
-- ===========================================================================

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

create index if not exists participants_tournament_idx on participants (tournament_id);
create index if not exists matches_tournament_idx on matches (tournament_id);
create index if not exists tournaments_created_idx on tournaments (created_at desc);

-- ===========================================================================
-- Row Level Security
--
-- HEADS UP: the policies below give anyone holding the anon key full read and
-- write access, which is what makes the app work with no sign-in. That is fine
-- for a private or shared-with-friends scoreboard, but it does mean anybody
-- with the key can edit or delete any tournament.
--
-- Before putting this anywhere public, add Supabase Auth, put an `owner_id
-- uuid references auth.users` column on `tournaments`, and swap the `using
-- (true)` clauses below for ownership checks.
-- ===========================================================================

alter table tournaments  enable row level security;
alter table participants enable row level security;
alter table matches      enable row level security;

drop policy if exists "open access" on tournaments;
drop policy if exists "open access" on participants;
drop policy if exists "open access" on matches;

create policy "open access" on tournaments  for all using (true) with check (true);
create policy "open access" on participants for all using (true) with check (true);
create policy "open access" on matches      for all using (true) with check (true);
