import type { TournamentFormat } from "./types";

export interface FormatMeta {
  id: TournamentFormat;
  name: string;
  tagline: string;
  description: string;
  minParticipants: number;
  maxParticipants: number;
  accent: string;
}

export const FORMATS: FormatMeta[] = [
  {
    id: "single_elimination",
    name: "Knockout",
    tagline: "Lose once, you're out",
    description:
      "A straight elimination bracket. Uneven entries get byes in the first round, handed to the top seeds.",
    minParticipants: 2,
    maxParticipants: 64,
    accent: "from-emerald-400 to-teal-500",
  },
  {
    id: "groups_knockout",
    name: "Groups + Knockout",
    tagline: "The World Cup format",
    description:
      "A round-robin group stage, then the top finishers from each group cross over into a knockout bracket.",
    minParticipants: 4,
    maxParticipants: 64,
    accent: "from-sky-400 to-indigo-500",
  },
  {
    id: "round_robin",
    name: "League",
    tagline: "Everyone plays everyone",
    description:
      "A single round-robin. Three points for a win, one for a draw, ranked by points then goal difference.",
    minParticipants: 3,
    maxParticipants: 24,
    accent: "from-amber-400 to-orange-500",
  },
  {
    id: "double_elimination",
    name: "Double Elimination",
    tagline: "Two lives each",
    description:
      "Lose in the winners bracket and you drop to the losers bracket. Lose twice and you're out.",
    minParticipants: 3,
    maxParticipants: 32,
    accent: "from-fuchsia-400 to-purple-500",
  },
];

export function getFormat(id: TournamentFormat): FormatMeta {
  const found = FORMATS.find((f) => f.id === id);
  if (!found) throw new Error(`Unknown tournament format: ${id}`);
  return found;
}

export const SPORT_PRESETS = [
  { name: "Football", emoji: "⚽", scoreLabel: "Goals" },
  { name: "Basketball", emoji: "🏀", scoreLabel: "Points" },
  { name: "Cricket", emoji: "🏏", scoreLabel: "Runs" },
  { name: "Tennis", emoji: "🎾", scoreLabel: "Sets" },
  { name: "Badminton", emoji: "🏸", scoreLabel: "Points" },
  { name: "Table Tennis", emoji: "🏓", scoreLabel: "Points" },
  { name: "Volleyball", emoji: "🏐", scoreLabel: "Sets" },
  { name: "Chess", emoji: "♟️", scoreLabel: "Score" },
  { name: "Esports", emoji: "🎮", scoreLabel: "Rounds" },
  { name: "Kabaddi", emoji: "🤼", scoreLabel: "Points" },
];

export function sportEmoji(sport: string): string {
  const hit = SPORT_PRESETS.find(
    (s) => s.name.toLowerCase() === sport.trim().toLowerCase(),
  );
  return hit?.emoji ?? "🏆";
}

export function scoreLabel(sport: string): string {
  const hit = SPORT_PRESETS.find(
    (s) => s.name.toLowerCase() === sport.trim().toLowerCase(),
  );
  return hit?.scoreLabel ?? "Score";
}
