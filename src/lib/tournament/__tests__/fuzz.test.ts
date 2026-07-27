import { generateTournament } from "../generate";
import { applyResult } from "../engine";
import type { TournamentBundle, TournamentFormat } from "../../types";

// deterministic PRNG so a failure is reproducible
function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FORMATS: TournamentFormat[] = [
  "single_elimination",
  "double_elimination",
  "round_robin",
  "groups_knockout",
];

let runs = 0;
let failures = 0;
let resetsSeen = 0;
const problems: string[] = [];

for (let seed = 1; seed <= 400; seed++) {
  const rand = mulberry(seed);
  const format = FORMATS[Math.floor(rand() * FORMATS.length)];
  const n = 3 + Math.floor(rand() * 22); // 3..24
  const groupCount = 2 + Math.floor(rand() * 5);

  if (format === "round_robin" && n > 24) continue;
  if (format === "groups_knockout" && n < groupCount * 2) continue;

  let b: TournamentBundle = generateTournament({
    name: `Fuzz ${seed}`,
    sport: "Football",
    format,
    participantNames: Array.from({ length: n }, (_, i) => `P${i + 1}`),
    groupCount,
    advancePerGroup: 2,
  });
  runs++;
  const tag = `seed=${seed} ${format} n=${n}${format === "groups_knockout" ? ` g=${groupCount}` : ""}`;

  for (let guard = 0; guard < 2000; guard++) {
    const next = b.matches.find((m) => m.status === "ready");
    if (!next) break;
    // knockout brackets cannot end in a draw, so force a winner there
    const drawsAllowed = next.bracket === "group" || next.bracket === "league";
    let home = Math.floor(rand() * 5);
    let away = Math.floor(rand() * 5);
    if (!drawsAllowed && home === away) away = home + 1;
    b = applyResult(b, next.id, home, away);
    if (guard === 1999) problems.push(`${tag}: never settled`);
  }

  const stuck = b.matches.filter((m) => m.status === "pending" || m.status === "ready");
  if (stuck.length > 0) {
    failures++;
    problems.push(`${tag}: ${stuck.length} match(es) stuck (${stuck.map((m) => m.round_label).join(", ")})`);
    continue;
  }
  if (b.tournament.status !== "complete" || !b.tournament.champion_id) {
    failures++;
    problems.push(`${tag}: finished with no champion`);
    continue;
  }

  // integrity: nobody appears twice in the same match, no phantom participants
  const ids = new Set(b.participants.map((p) => p.id));
  for (const m of b.matches) {
    if (m.home_id && m.away_id && m.home_id === m.away_id) {
      failures++;
      problems.push(`${tag}: ${m.round_label} has the same participant on both sides`);
    }
    for (const id of [m.home_id, m.away_id, m.winner_id, m.loser_id]) {
      if (id && !ids.has(id)) {
        failures++;
        problems.push(`${tag}: ${m.round_label} references an unknown participant`);
      }
    }
    const isTable = m.bracket === "group" || m.bracket === "league";
    if (!isTable && m.status === "complete" && m.home_id && m.away_id && m.winner_id === null) {
      failures++;
      problems.push(`${tag}: ${m.round_label} completed as a draw in a knockout bracket`);
    }
  }

  // elimination invariants
  const losses = new Map<string, number>();
  for (const m of b.matches) if (m.loser_id) losses.set(m.loser_id, (losses.get(m.loser_id) ?? 0) + 1);
  const cap = format === "double_elimination" ? 2 : 1;
  if (format === "single_elimination" || format === "double_elimination") {
    const over = [...losses.entries()].filter(([, v]) => v > cap);
    if (over.length) {
      failures++;
      problems.push(`${tag}: ${over.length} participant(s) exceeded ${cap} loss(es)`);
    }
    const champLosses = losses.get(b.tournament.champion_id) ?? 0;
    if (champLosses > cap - 1) {
      failures++;
      problems.push(`${tag}: champion has ${champLosses} losses`);
    }
  }

  if (format === "double_elimination") {
    const reset = b.matches.find((m) => m.bracket === "grand_final" && m.round === 1);
    if (reset?.status === "complete" && reset.home_id) resetsSeen++;
  }
}

console.log(`\nfuzz runs: ${runs}`);
console.log(`grand-final resets exercised: ${resetsSeen}`);
console.log(`failures: ${failures}`);
for (const p of problems.slice(0, 25)) console.log(`  ✗ ${p}`);
console.log(failures === 0 ? "\nALL PASS\n" : "\nFAILED\n");
process.exit(failures === 0 ? 0 : 1);
