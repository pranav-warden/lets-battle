import type {
  Match,
  Participant,
  SlotName,
  SlotSource,
  StandingRow,
  TournamentBundle,
} from "../types";
import { ordinal } from "./seeding";

const WIN_POINTS = 3;
const DRAW_POINTS = 1;

function setSlot(match: Match, slot: SlotName, value: string | null): boolean {
  const key = slot === "home" ? "home_id" : "away_id";
  if (match[key] === value) return false;
  match[key] = value;
  return true;
}

function clearResult(match: Match): boolean {
  if (
    match.home_score === null &&
    match.away_score === null &&
    match.winner_id === null &&
    match.loser_id === null &&
    match.played_at === null
  ) {
    return false;
  }
  match.home_score = null;
  match.away_score = null;
  match.winner_id = null;
  match.loser_id = null;
  match.played_at = null;
  return true;
}

/** Only table formats can end level — a bracket match has to produce a winner. */
export function allowsDraw(match: Match): boolean {
  return match.bracket === "group" || match.bracket === "league";
}

/** Matches that make up a group's (or the league's) table. */
function tableMatches(matches: Match[], groupName: string | null): Match[] {
  return groupName === null
    ? matches.filter((m) => m.bracket === "league")
    : matches.filter((m) => m.bracket === "group" && m.group_name === groupName);
}

function groupIsComplete(matches: Match[], groupName: string): boolean {
  const rows = tableMatches(matches, groupName);
  return rows.length > 0 && rows.every((m) => m.status === "complete" || m.status === "void");
}

/**
 * Re-derives every downstream slot from the results already recorded, resolves
 * byes and walkovers, and marks playable matches as ready. Safe to run against
 * any bundle at any time — it is a pure fixpoint over the stored results.
 */
export function propagate(bundle: TournamentBundle): TournamentBundle {
  const matches = bundle.matches.map((m) => ({ ...m }));
  const byId = new Map(matches.map((m) => [m.id, m]));

  /** `${matchId}:${slot}` -> id of the match that feeds it */
  const feeders = new Map<string, string>();
  for (const m of matches) {
    if (m.win_to_match && m.win_to_slot) {
      feeders.set(`${m.win_to_match}:${m.win_to_slot}`, m.id);
    }
    if (m.lose_to_match && m.lose_to_slot) {
      feeders.set(`${m.lose_to_match}:${m.lose_to_slot}`, m.id);
    }
  }

  const slotSettled = (match: Match, slot: SlotName): boolean => {
    const feederId = feeders.get(`${match.id}:${slot}`);
    if (feederId) {
      const feeder = byId.get(feederId);
      return !feeder || feeder.status === "complete" || feeder.status === "void";
    }
    const source = slot === "home" ? match.home_source : match.away_source;
    if (source?.kind === "group") return groupIsComplete(matches, source.group);
    return true;
  };

  const gf1 = matches.find((m) => m.bracket === "grand_final" && m.round === 0);
  const gf2 = matches.find((m) => m.bracket === "grand_final" && m.round === 1);

  for (let pass = 0; pass < 64; pass++) {
    let changed = false;

    // 1. every settled result feeds its destinations
    for (const m of matches) {
      if (m.status !== "complete" && m.status !== "void") continue;
      if (m.win_to_match && m.win_to_slot) {
        const target = byId.get(m.win_to_match);
        if (target && setSlot(target, m.win_to_slot, m.winner_id)) changed = true;
      }
      if (m.lose_to_match && m.lose_to_slot) {
        const target = byId.get(m.lose_to_match);
        if (target && setSlot(target, m.lose_to_slot, m.loser_id)) changed = true;
      }
    }

    // 2. group qualifiers drop into their knockout slots once the group ends
    for (const m of matches) {
      for (const slot of ["home", "away"] as SlotName[]) {
        const source = slot === "home" ? m.home_source : m.away_source;
        if (source?.kind !== "group") continue;
        const table = groupIsComplete(matches, source.group)
          ? computeStandings(bundle.participants, matches, source.group)
          : [];
        const qualifier = table[source.position - 1]?.participant_id ?? null;
        if (setSlot(m, slot, qualifier)) {
          clearResult(m);
          m.status = "pending";
          changed = true;
        }
      }
    }

    // 3. grand final bracket reset — only live if the losers-bracket finalist
    //    won the grand final, since both sides then have one defeat each
    if (gf1 && gf2) {
      const resetLive =
        gf1.status === "complete" &&
        gf1.winner_id !== null &&
        gf1.winner_id === gf1.away_id;
      const wantHome = resetLive ? gf1.home_id : null;
      const wantAway = resetLive ? gf1.away_id : null;
      if (gf2.home_id !== wantHome || gf2.away_id !== wantAway) {
        setSlot(gf2, "home", wantHome);
        setSlot(gf2, "away", wantAway);
        clearResult(gf2);
        gf2.status = resetLive ? "ready" : "void";
        changed = true;
      } else if (!resetLive && gf2.status !== "void") {
        gf2.status = "void";
        changed = true;
      }
    }

    // 4. settle readiness, byes and walkovers
    for (const m of matches) {
      if (m.status === "complete") continue;
      if (m.bracket === "grand_final" && m.round === 1) continue; // handled above
      const settled = slotSettled(m, "home") && slotSettled(m, "away");

      if (!settled) {
        if (m.status !== "pending") {
          m.status = "pending";
          changed = true;
        }
        continue;
      }

      if (m.home_id && m.away_id) {
        if (m.status !== "ready") {
          m.status = "ready";
          changed = true;
        }
        continue;
      }

      // one side present -> walkover; neither -> the match never happens
      const solo = m.home_id ?? m.away_id;
      const nextStatus = solo ? "complete" : "void";
      if (m.status !== nextStatus || m.winner_id !== solo) {
        m.status = nextStatus;
        m.winner_id = solo;
        m.loser_id = null;
        m.home_score = null;
        m.away_score = null;
        changed = true;
      }
    }

    if (!changed) break;
  }

  const tournament = { ...bundle.tournament };
  const champion = findChampion(bundle, matches);
  tournament.champion_id = champion;
  tournament.status = champion ? "complete" : "active";

  return { tournament, participants: bundle.participants, matches };
}

function findChampion(bundle: TournamentBundle, matches: Match[]): string | null {
  const { format } = bundle.tournament;

  if (format === "round_robin") {
    const all = tableMatches(matches, null);
    const done = all.length > 0 && all.every((m) => m.status === "complete" || m.status === "void");
    if (!done) return null;
    return computeStandings(bundle.participants, matches, null)[0]?.participant_id ?? null;
  }

  if (format === "double_elimination") {
    const gf2 = matches.find((m) => m.bracket === "grand_final" && m.round === 1);
    if (gf2 && gf2.status === "complete") return gf2.winner_id;
    const gf1 = matches.find((m) => m.bracket === "grand_final" && m.round === 0);
    if (gf1 && gf1.status === "complete" && gf1.winner_id === gf1.home_id) {
      return gf1.winner_id;
    }
    return null;
  }

  const knockout = matches.filter((m) => m.bracket === "winners");
  if (knockout.length === 0) return null;
  const lastRound = Math.max(...knockout.map((m) => m.round));
  const final = knockout.find((m) => m.round === lastRound && m.slot === 0);
  return final && final.status === "complete" ? final.winner_id : null;
}

/**
 * Records a score and rebuilds everything downstream of it. Editing an already
 * played match wipes the results that flowed from it, so the bracket never
 * shows a participant who no longer belongs there.
 */
export function applyResult(
  bundle: TournamentBundle,
  matchId: string,
  homeScore: number,
  awayScore: number,
): TournamentBundle {
  const matches = bundle.matches.map((m) => ({ ...m }));
  const byId = new Map(matches.map((m) => [m.id, m]));
  const match = byId.get(matchId);
  if (!match) throw new Error(`No such match: ${matchId}`);
  if (!match.home_id || !match.away_id) {
    throw new Error("Both sides must be decided before a score can be recorded");
  }
  if (homeScore === awayScore && !allowsDraw(match)) {
    throw new Error("A knockout match needs a winner — level scores can't advance anyone");
  }

  // wipe anything that was derived from the previous result
  const queue: Match[] = [match];
  const seen = new Set<string>([match.id]);
  while (queue.length) {
    const current = queue.shift()!;
    const routes: [string | null, SlotName | null][] = [
      [current.win_to_match, current.win_to_slot],
      [current.lose_to_match, current.lose_to_slot],
    ];
    for (const [targetId, slot] of routes) {
      if (!targetId || !slot) continue;
      const target = byId.get(targetId);
      if (!target) continue;
      setSlot(target, slot, null);
      clearResult(target);
      target.status = "pending";
      if (!seen.has(target.id)) {
        seen.add(target.id);
        queue.push(target);
      }
    }
  }

  match.home_score = homeScore;
  match.away_score = awayScore;
  match.status = "complete";
  match.played_at = new Date().toISOString();

  if (homeScore > awayScore) {
    match.winner_id = match.home_id;
    match.loser_id = match.away_id;
  } else if (awayScore > homeScore) {
    match.winner_id = match.away_id;
    match.loser_id = match.home_id;
  } else {
    match.winner_id = null;
    match.loser_id = null;
  }

  return propagate({ ...bundle, matches });
}

/** Undo a recorded result, returning the match to the schedule. */
export function clearMatchResult(
  bundle: TournamentBundle,
  matchId: string,
): TournamentBundle {
  const matches = bundle.matches.map((m) => ({ ...m }));
  const match = matches.find((m) => m.id === matchId);
  if (!match) throw new Error(`No such match: ${matchId}`);
  clearResult(match);
  match.status = "ready";
  return propagate({ ...bundle, matches });
}

/**
 * League table for a group (or the whole league when `groupName` is null).
 * Ranked on points, then goal difference, then goals scored, then the mini
 * table between the tied participants, then name.
 */
export function computeStandings(
  participants: Participant[],
  matches: Match[],
  groupName: string | null,
): StandingRow[] {
  const pool =
    groupName === null
      ? participants
      : participants.filter((p) => p.group_name === groupName);

  const rows = new Map<string, StandingRow>(
    pool.map((p) => [
      p.id,
      {
        participant_id: p.id,
        name: p.name,
        seed: p.seed,
        group_name: p.group_name,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goals_for: 0,
        goals_against: 0,
        goal_diff: 0,
        points: 0,
        form: [],
        position: 0,
      },
    ]),
  );

  const played = tableMatches(matches, groupName)
    .filter((m) => m.status === "complete" && m.home_score !== null && m.away_score !== null)
    .sort((a, b) => a.round - b.round || a.slot - b.slot);

  for (const m of played) {
    const home = m.home_id ? rows.get(m.home_id) : undefined;
    const away = m.away_id ? rows.get(m.away_id) : undefined;
    const hs = m.home_score!;
    const as = m.away_score!;

    for (const [side, own, opp] of [
      [home, hs, as],
      [away, as, hs],
    ] as [StandingRow | undefined, number, number][]) {
      if (!side) continue;
      side.played += 1;
      side.goals_for += own;
      side.goals_against += opp;
      side.goal_diff = side.goals_for - side.goals_against;
      if (own > opp) {
        side.won += 1;
        side.points += WIN_POINTS;
        side.form.push("W");
      } else if (own === opp) {
        side.drawn += 1;
        side.points += DRAW_POINTS;
        side.form.push("D");
      } else {
        side.lost += 1;
        side.form.push("L");
      }
      if (side.form.length > 5) side.form.shift();
    }
  }

  const table = [...rows.values()];

  // head-to-head points between everyone tied on the primary criteria
  const headToHead = (ids: Set<string>) => {
    const mini = new Map<string, number>([...ids].map((id) => [id, 0]));
    for (const m of played) {
      if (!m.home_id || !m.away_id) continue;
      if (!ids.has(m.home_id) || !ids.has(m.away_id)) continue;
      const hs = m.home_score!;
      const as = m.away_score!;
      if (hs > as) mini.set(m.home_id, mini.get(m.home_id)! + WIN_POINTS);
      else if (as > hs) mini.set(m.away_id, mini.get(m.away_id)! + WIN_POINTS);
      else {
        mini.set(m.home_id, mini.get(m.home_id)! + DRAW_POINTS);
        mini.set(m.away_id, mini.get(m.away_id)! + DRAW_POINTS);
      }
    }
    return mini;
  };

  table.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goal_diff !== a.goal_diff) return b.goal_diff - a.goal_diff;
    if (b.goals_for !== a.goals_for) return b.goals_for - a.goals_for;
    const tied = table.filter(
      (r) =>
        r.points === a.points &&
        r.goal_diff === a.goal_diff &&
        r.goals_for === a.goals_for,
    );
    if (tied.length > 1) {
      const mini = headToHead(new Set(tied.map((r) => r.participant_id)));
      const diff = (mini.get(b.participant_id) ?? 0) - (mini.get(a.participant_id) ?? 0);
      if (diff !== 0) return diff;
    }
    // still level: fall back to seeding, which stands in for the draw and
    // keeps an unplayed table in a sensible order rather than an alphabetical one
    return a.seed - b.seed;
  });

  table.forEach((row, i) => (row.position = i + 1));
  return table;
}

/**
 * Text shown in a slot that has no participant yet. `short` drops the word
 * "Group" for tight side-by-side layouts where the context is already clear.
 */
export function slotPlaceholder(source: SlotSource | null, short = false): string {
  if (!source) return "Bye";
  if (source.kind === "match") return source.label;
  const where = short ? source.group : `Group ${source.group}`;
  if (source.position === 1) return `Winner ${where}`;
  if (source.position === 2) return `Runner-up ${where}`;
  return `${ordinal(source.position)} ${where}`;
}
