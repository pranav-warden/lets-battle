import type {
  Match,
  Participant,
  SlotSource,
  TournamentBundle,
  TournamentFormat,
  Tournament,
} from "../types";
import {
  bracketCode,
  bracketSize,
  groupLetter,
  knockoutRoundLabel,
  matchCode,
  roundRobinRounds,
  seedOrder,
} from "./seeding";
import { propagate } from "./engine";

export interface GenerateInput {
  name: string;
  sport: string;
  format: TournamentFormat;
  participantNames: string[];
  groupCount?: number;
  advancePerGroup?: number;
}

const uid = () => crypto.randomUUID();

/** How a bracket names its matches — knockouts use QF/SF/F, double elim W/L. */
type CodeFn = (round: number, slot: number, matchesInRound: number) => string;

const KNOCKOUT_CODE: CodeFn = (_round, slot, inRound) => matchCode(inRound, slot);

function blankMatch(tournamentId: string, over: Partial<Match>): Match {
  return {
    id: uid(),
    tournament_id: tournamentId,
    bracket: "winners",
    round: 0,
    slot: 0,
    round_label: "",
    group_name: null,
    home_id: null,
    away_id: null,
    home_source: null,
    away_source: null,
    home_score: null,
    away_score: null,
    status: "pending",
    winner_id: null,
    loser_id: null,
    win_to_match: null,
    win_to_slot: null,
    lose_to_match: null,
    lose_to_slot: null,
    played_at: null,
    ...over,
  };
}

/**
 * Build a knockout bracket over `entrants`, where an entrant is either a real
 * participant id or a placeholder source (group qualifier). Entrants are given
 * in seed order; `size - entrants.length` byes are handed to the top seeds.
 *
 * Returns the matches plus the id of the final, so callers can chain onto it.
 */
function buildKnockout(
  tournamentId: string,
  entrants: { id: string | null; source: SlotSource | null }[],
  bracket: "winners" | "losers",
  codeFor: CodeFn = KNOCKOUT_CODE,
): { matches: Match[][]; finalId: string } {
  const size = bracketSize(entrants.length);
  const order = seedOrder(size);
  const roundCount = Math.log2(size);
  const grid: Match[][] = [];

  for (let r = 0; r < roundCount; r++) {
    const inRound = size / 2 ** (r + 1);
    const label = knockoutRoundLabel(inRound);
    grid.push(
      Array.from({ length: inRound }, (_, s) =>
        blankMatch(tournamentId, {
          bracket,
          round: r,
          slot: s,
          round_label: label,
        }),
      ),
    );
  }

  // seat the entrants in round 0
  for (let s = 0; s < size / 2; s++) {
    const match = grid[0][s];
    const seats: ["home", "away"] = ["home", "away"];
    seats.forEach((seat, i) => {
      const seed = order[s * 2 + i];
      const entrant = seed <= entrants.length ? entrants[seed - 1] : null;
      if (seat === "home") {
        match.home_id = entrant?.id ?? null;
        match.home_source = entrant?.source ?? null;
      } else {
        match.away_id = entrant?.id ?? null;
        match.away_source = entrant?.source ?? null;
      }
    });
  }

  // wire winners forward and label the empty slots of later rounds
  for (let r = 0; r < roundCount - 1; r++) {
    const inRound = grid[r].length;
    for (let s = 0; s < inRound; s++) {
      const target = grid[r + 1][Math.floor(s / 2)];
      const seat: "home" | "away" = s % 2 === 0 ? "home" : "away";
      grid[r][s].win_to_match = target.id;
      grid[r][s].win_to_slot = seat;
      const source: SlotSource = {
        kind: "match",
        label: `Winner ${codeFor(r, s, inRound)}`,
      };
      if (seat === "home") target.home_source = source;
      else target.away_source = source;
    }
  }

  return { matches: grid, finalId: grid[roundCount - 1][0].id };
}

function buildRoundRobin(
  tournamentId: string,
  ids: string[],
  groupName: string | null,
): Match[] {
  const labelFor = (r: number) =>
    groupName ? `Group ${groupName} · MD${r + 1}` : `Matchday ${r + 1}`;

  return roundRobinRounds(ids.length).flatMap((pairs, r) =>
    pairs.map((pair, s) =>
      blankMatch(tournamentId, {
        bracket: groupName ? "group" : "league",
        round: r,
        slot: s,
        round_label: labelFor(r),
        group_name: groupName,
        home_id: ids[pair[0]],
        away_id: ids[pair[1]],
        status: "ready",
      }),
    ),
  );
}

/**
 * Losers-bracket shape for a winners bracket of `size` entrants.
 * For size 2^k there are 2k-2 losers rounds; round 2j holds the losers-only
 * pairings and round 2j+1 absorbs the fresh dropouts from winners round j+1.
 */
function buildLosersBracket(
  tournamentId: string,
  size: number,
  winners: Match[][],
): Match[][] {
  const k = Math.log2(size);
  const roundCount = Math.max(0, 2 * k - 2);
  const grid: Match[][] = [];

  for (let i = 0; i < roundCount; i++) {
    const j = Math.floor(i / 2);
    const inRound = size / 2 ** (j + 2);
    grid.push(
      Array.from({ length: inRound }, (_, s) =>
        blankMatch(tournamentId, {
          bracket: "losers",
          round: i,
          slot: s,
          round_label: `Losers Round ${i + 1}`,
        }),
      ),
    );
  }
  if (roundCount === 0) return grid;

  grid[roundCount - 1][0].round_label = "Losers Final";

  // winners round 0 dropouts pair off into losers round 0
  winners[0].forEach((m, s) => {
    const target = grid[0][Math.floor(s / 2)];
    m.lose_to_match = target.id;
    m.lose_to_slot = s % 2 === 0 ? "home" : "away";
    const source: SlotSource = {
      kind: "match",
      label: `Loser ${bracketCode("W", 0, s)}`,
    };
    if (m.lose_to_slot === "home") target.home_source = source;
    else target.away_source = source;
  });

  // later winners rounds drop into the odd (major) losers rounds
  for (let j = 0; j + 1 < k; j++) {
    const lbRound = 2 * j + 1;
    const wbRound = winners[j + 1];
    wbRound.forEach((m, s) => {
      // flip the order on alternating rounds so dropouts don't immediately
      // meet the player who just knocked them out
      const idx = j % 2 === 0 ? wbRound.length - 1 - s : s;
      const target = grid[lbRound][idx];
      m.lose_to_match = target.id;
      m.lose_to_slot = "away";
      target.away_source = {
        kind: "match",
        label: `Loser ${bracketCode("W", j + 1, s)}`,
      };
    });
  }

  // wire the losers bracket forward
  for (let i = 0; i + 1 < roundCount; i++) {
    grid[i].forEach((m, s) => {
      const even = i % 2 === 0;
      const target = even ? grid[i + 1][s] : grid[i + 1][Math.floor(s / 2)];
      const seat: "home" | "away" = even ? "home" : s % 2 === 0 ? "home" : "away";
      m.win_to_match = target.id;
      m.win_to_slot = seat;
      const source: SlotSource = {
        kind: "match",
        label: `Winner ${bracketCode("L", i, s)}`,
      };
      if (seat === "home") target.home_source = source;
      else target.away_source = source;
    });
  }

  return grid;
}

export function generateTournament(input: GenerateInput): TournamentBundle {
  const tournamentId = uid();
  const names = input.participantNames.map((n) => n.trim()).filter(Boolean);

  const participants: Participant[] = names.map((name, i) => ({
    id: uid(),
    tournament_id: tournamentId,
    name,
    seed: i + 1,
    group_name: null,
  }));

  const tournament: Tournament = {
    id: tournamentId,
    name: input.name.trim(),
    sport: input.sport.trim(),
    format: input.format,
    participant_count: participants.length,
    group_count: 0,
    advance_per_group: 0,
    status: "active",
    champion_id: null,
    created_at: new Date().toISOString(),
    is_protected: false, // set by the store if the creator supplies a password
  };

  let matches: Match[] = [];

  if (input.format === "single_elimination") {
    const { matches: grid } = buildKnockout(
      tournamentId,
      participants.map((p) => ({ id: p.id, source: null })),
      "winners",
    );
    matches = grid.flat();
  }

  if (input.format === "round_robin") {
    matches = buildRoundRobin(
      tournamentId,
      participants.map((p) => p.id),
      null,
    );
  }

  if (input.format === "double_elimination") {
    const size = bracketSize(participants.length);
    const { matches: wb } = buildKnockout(
      tournamentId,
      participants.map((p) => ({ id: p.id, source: null })),
      "winners",
      (round, slot) => bracketCode("W", round, slot),
    );
    wb.forEach((round, r) => {
      const label = r === wb.length - 1 ? "Winners Final" : `Winners Round ${r + 1}`;
      round.forEach((m) => (m.round_label = label));
    });

    const lb = buildLosersBracket(tournamentId, size, wb);

    const grandFinal = blankMatch(tournamentId, {
      bracket: "grand_final",
      round: 0,
      slot: 0,
      round_label: "Grand Final",
      home_source: { kind: "match", label: "Winners Bracket champion" },
      away_source: { kind: "match", label: "Losers Bracket champion" },
    });
    // Bracket reset: only played if the losers-bracket side wins the grand
    // final, since at that point both finalists have exactly one defeat.
    const reset = blankMatch(tournamentId, {
      bracket: "grand_final",
      round: 1,
      slot: 0,
      round_label: "Grand Final (Reset)",
      home_source: { kind: "match", label: "Grand Final rematch" },
      away_source: { kind: "match", label: "Grand Final rematch" },
    });

    const wbFinal = wb[wb.length - 1][0];
    wbFinal.win_to_match = grandFinal.id;
    wbFinal.win_to_slot = "home";

    if (lb.length > 0) {
      const lbFinal = lb[lb.length - 1][0];
      lbFinal.win_to_match = grandFinal.id;
      lbFinal.win_to_slot = "away";
    } else {
      // 2-entrant edge case: the single winners match feeds both sides
      wbFinal.lose_to_match = grandFinal.id;
      wbFinal.lose_to_slot = "away";
    }

    matches = [...wb.flat(), ...lb.flat(), grandFinal, reset];
  }

  if (input.format === "groups_knockout") {
    const groupCount = Math.max(1, input.groupCount ?? 2);
    // snake draft so each group gets an even spread of seeds
    participants.forEach((p, i) => {
      const row = Math.floor(i / groupCount);
      const col = i % groupCount;
      const g = row % 2 === 0 ? col : groupCount - 1 - col;
      p.group_name = groupLetter(g);
    });

    const groups = Array.from({ length: groupCount }, (_, g) =>
      participants.filter((p) => p.group_name === groupLetter(g)),
    );
    const smallestGroup = Math.min(...groups.map((g) => g.length));
    const advance = Math.max(
      1,
      Math.min(input.advancePerGroup ?? 2, smallestGroup),
    );

    tournament.group_count = groupCount;
    tournament.advance_per_group = advance;

    const groupMatches = groups.flatMap((g, i) =>
      buildRoundRobin(
        tournamentId,
        g.map((p) => p.id),
        groupLetter(i),
      ),
    );

    // Qualifiers in seed order: every group winner, then every runner-up, ...
    const qualifiers: { id: string | null; source: SlotSource }[] = [];
    for (let pos = 1; pos <= advance; pos++) {
      for (let g = 0; g < groupCount; g++) {
        qualifiers.push({
          id: null,
          source: { kind: "group", group: groupLetter(g), position: pos },
        });
      }
    }

    const { matches: koGrid } = buildKnockout(tournamentId, qualifiers, "winners");
    avoidSameGroupOpeners(koGrid[0]);
    matches = [...groupMatches, ...koGrid.flat()];
  }

  return propagate({ tournament, participants, matches });
}

/**
 * Group-stage qualifiers should not meet a team from their own group in the
 * first knockout round. Standard seeding already avoids this for an even number
 * of groups; for odd counts we swap the offending away slots.
 */
function avoidSameGroupOpeners(firstRound: Match[]): void {
  const groupOf = (s: SlotSource | null) =>
    s && s.kind === "group" ? s.group : null;

  for (const match of firstRound) {
    const home = groupOf(match.home_source);
    const away = groupOf(match.away_source);
    if (!home || !away || home !== away) continue;

    const swap = firstRound.find((other) => {
      if (other === match) return false;
      const oHome = groupOf(other.home_source);
      const oAway = groupOf(other.away_source);
      if (!oHome || !oAway) return false;
      return oHome !== away && oAway !== home;
    });
    if (!swap) continue;

    const tmp = match.away_source;
    match.away_source = swap.away_source;
    swap.away_source = tmp;
  }
}
