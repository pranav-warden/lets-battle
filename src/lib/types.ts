export type TournamentFormat =
  | "single_elimination"
  | "double_elimination"
  | "round_robin"
  | "groups_knockout";

export type BracketKind = "winners" | "losers" | "grand_final" | "group" | "league";

export type MatchStatus = "pending" | "ready" | "complete" | "void";

export type SlotName = "home" | "away";

/** Where a knockout slot gets its participant from, before the feeder exists. */
export type SlotSource =
  | { kind: "match"; label: string }
  | { kind: "group"; group: string; position: number };

export interface Tournament {
  id: string;
  name: string;
  sport: string;
  format: TournamentFormat;
  participant_count: number;
  /** groups_knockout only */
  group_count: number;
  /** groups_knockout only — how many per group reach the knockout stage */
  advance_per_group: number;
  status: "active" | "complete";
  champion_id: string | null;
  created_at: string;
  /**
   * Whether a password is required to open or change this tournament. Derived
   * server-side from the stored hash — the hash itself never leaves Postgres.
   */
  is_protected: boolean;
}

export interface Participant {
  id: string;
  tournament_id: string;
  name: string;
  seed: number;
  /** "A", "B", ... for group formats, null otherwise */
  group_name: string | null;
}

export interface Match {
  id: string;
  tournament_id: string;
  bracket: BracketKind;
  /** 0-indexed round within its own bracket */
  round: number;
  /** 0-indexed position within the round */
  slot: number;
  round_label: string;
  group_name: string | null;

  home_id: string | null;
  away_id: string | null;
  home_source: SlotSource | null;
  away_source: SlotSource | null;

  home_score: number | null;
  away_score: number | null;

  status: MatchStatus;
  winner_id: string | null;
  loser_id: string | null;

  /** routing — where the winner/loser of this match goes next */
  win_to_match: string | null;
  win_to_slot: SlotName | null;
  lose_to_match: string | null;
  lose_to_slot: SlotName | null;

  played_at: string | null;
}

export interface TournamentBundle {
  tournament: Tournament;
  participants: Participant[];
  matches: Match[];
}

export interface StandingRow {
  participant_id: string;
  name: string;
  seed: number;
  group_name: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  goal_diff: number;
  points: number;
  /** last five results, most recent last */
  form: ("W" | "D" | "L")[];
  position: number;
}
