import { generateTournament } from "../generate";
import { applyResult, computeStandings } from "../engine";
import type { TournamentBundle, TournamentFormat } from "../../types";

let failures = 0;
function check(label: string, cond: boolean, extra?: unknown) {
  if (!cond) {
    failures++;
    console.log(`  ✗ ${label}`, extra ?? "");
  } else {
    console.log(`  ✓ ${label}`);
  }
}

const names = (n: number) => Array.from({ length: n }, (_, i) => `P${i + 1}`);

function makeBundle(format: TournamentFormat, n: number, extra = {}): TournamentBundle {
  return generateTournament({
    name: "Test Cup",
    sport: "Football",
    format,
    participantNames: names(n),
    ...extra,
  });
}

/** Play out every ready match until the tournament resolves. Lower seed wins. */
function playAll(bundle: TournamentBundle, rng: () => number = () => 0.7): TournamentBundle {
  let b = bundle;
  for (let guard = 0; guard < 500; guard++) {
    const next = b.matches.find((m) => m.status === "ready");
    if (!next) break;
    const home = rng() > 0.5 ? 2 : 1;
    const away = home === 2 ? 1 : 2;
    b = applyResult(b, next.id, home, away);
  }
  return b;
}

function summary(b: TournamentBundle) {
  const name = (id: string | null) => b.participants.find((p) => p.id === id)?.name ?? "—";
  return {
    status: b.tournament.status,
    champion: name(b.tournament.champion_id),
    total: b.matches.length,
    complete: b.matches.filter((m) => m.status === "complete").length,
    void: b.matches.filter((m) => m.status === "void").length,
    pending: b.matches.filter((m) => m.status === "pending").length,
    ready: b.matches.filter((m) => m.status === "ready").length,
  };
}

console.log("\n=== SINGLE ELIMINATION ===");
for (const n of [2, 3, 4, 5, 8, 11, 16, 23]) {
  const b = playAll(makeBundle("single_elimination", n));
  const s = summary(b);
  check(
    `n=${n} completes with a champion (${s.champion})`,
    s.status === "complete" && s.champion !== "—" && s.pending === 0 && s.ready === 0,
    s,
  );
  // every participant except the champion loses exactly once
  const losses = new Map<string, number>();
  for (const m of b.matches) if (m.loser_id) losses.set(m.loser_id, (losses.get(m.loser_id) ?? 0) + 1);
  check(`n=${n} nobody loses twice`, [...losses.values()].every((v) => v === 1), [...losses.values()]);
}

console.log("\n=== SEEDING SANITY (no byes for low seeds) ===");
{
  const b = makeBundle("single_elimination", 5);
  const r0 = b.matches.filter((m) => m.bracket === "winners" && m.round === 0);
  const byes = r0.filter((m) => m.status === "complete").map((m) => b.participants.find((p) => p.id === m.winner_id)?.name);
  check("n=5 gives 3 byes to the top 3 seeds", JSON.stringify(byes.sort()) === JSON.stringify(["P1", "P2", "P3"]), byes);
}

console.log("\n=== ROUND ROBIN ===");
for (const n of [3, 4, 5, 8]) {
  const b = playAll(makeBundle("round_robin", n));
  const expected = (n * (n - 1)) / 2;
  const s = summary(b);
  check(`n=${n} schedules ${expected} matches`, b.matches.length === expected, b.matches.length);
  check(`n=${n} completes with a champion (${s.champion})`, s.status === "complete", s);
  const table = computeStandings(b.participants, b.matches, null);
  check(`n=${n} everyone plays ${n - 1} matches`, table.every((r) => r.played === n - 1), table.map((r) => r.played));
  const totalPts = table.reduce((a, r) => a + r.points, 0);
  check(`n=${n} points conserved`, totalPts === expected * 3 || totalPts === expected * 2, totalPts);
}

console.log("\n=== GROUPS + KNOCKOUT ===");
for (const [n, groups] of [[8, 2], [16, 4], [32, 8], [12, 3], [24, 6]] as [number, number][]) {
  const b = playAll(makeBundle("groups_knockout", n, { groupCount: groups, advancePerGroup: 2 }));
  const s = summary(b);
  check(`n=${n}/${groups} groups completes (${s.champion})`, s.status === "complete" && s.pending === 0 && s.ready === 0, s);
  const gm = b.matches.filter((m) => m.bracket === "group");
  const per = n / groups;
  check(`n=${n}/${groups} group matches = ${(groups * per * (per - 1)) / 2}`, gm.length === (groups * per * (per - 1)) / 2, gm.length);
}
{
  // first knockout round should not pair two teams from the same group
  for (const groups of [2, 3, 4, 5, 6, 8]) {
    const b = makeBundle("groups_knockout", groups * 4, { groupCount: groups, advancePerGroup: 2 });
    const ko = b.matches.filter((m) => m.bracket === "winners" && m.round === 0);
    const clash = ko.filter(
      (m) =>
        m.home_source?.kind === "group" &&
        m.away_source?.kind === "group" &&
        m.home_source.group === m.away_source.group,
    );
    check(`${groups} groups: no same-group opener`, clash.length === 0, clash.length);
  }
}

console.log("\n=== DOUBLE ELIMINATION ===");
for (const n of [4, 8, 16, 5, 6, 11]) {
  const b = playAll(makeBundle("double_elimination", n));
  const s = summary(b);
  check(`n=${n} completes with a champion (${s.champion})`, s.status === "complete" && s.pending === 0 && s.ready === 0, s);
  const losses = new Map<string, number>();
  for (const m of b.matches) if (m.loser_id) losses.set(m.loser_id, (losses.get(m.loser_id) ?? 0) + 1);
  check(`n=${n} nobody loses more than twice`, [...losses.values()].every((v) => v <= 2), [...losses.values()]);
  const champLosses = losses.get(b.tournament.champion_id!) ?? 0;
  check(`n=${n} champion has at most 1 loss`, champLosses <= 1, champLosses);
}

console.log("\n=== DRAW IS DETERMINISTIC (wizard preview must match reality) ===");
{
  // The wizard previews a draw by running the generator, then runs it again on
  // create. Identical inputs must produce an identical draw or the preview lies.
  const draw = (b: TournamentBundle) => {
    const seat = new Map(b.participants.map((p) => [p.id, p.name]));
    const groups = b.participants
      .map((p) => `${p.name}@${p.group_name}`)
      .sort()
      .join("|");
    const openers = b.matches
      .filter((m) => m.bracket === "winners" && m.round === 0)
      .sort((a, x) => a.slot - x.slot)
      .map(
        (m) =>
          `${JSON.stringify(m.home_source)}v${JSON.stringify(m.away_source)}`,
      )
      .join("|");
    return { groups, openers, seat };
  };

  for (const [n, groups] of [[16, 4], [12, 3], [8, 2], [30, 6], [23, 5]] as [number, number][]) {
    const opts = { groupCount: groups, advancePerGroup: 2 };
    const a = draw(makeBundle("groups_knockout", n, opts));
    const b = draw(makeBundle("groups_knockout", n, opts));
    check(`n=${n}/${groups}: group assignment is stable`, a.groups === b.groups);
    check(`n=${n}/${groups}: knockout crossover is stable`, a.openers === b.openers);
  }

  // and the ids really are the only thing that differs between two runs
  const one = makeBundle("groups_knockout", 16, { groupCount: 4, advancePerGroup: 2 });
  const two = makeBundle("groups_knockout", 16, { groupCount: 4, advancePerGroup: 2 });
  check(
    "ids differ between runs",
    one.tournament.id !== two.tournament.id &&
      one.participants[0].id !== two.participants[0].id,
  );
  check(
    "match counts identical",
    one.matches.length === two.matches.length,
    [one.matches.length, two.matches.length],
  );
}

console.log("\n=== EDIT A RESULT (downstream invalidation) ===");
{
  let b = makeBundle("single_elimination", 4);
  const r0 = b.matches.filter((m) => m.bracket === "winners" && m.round === 0).sort((a, x) => a.slot - x.slot);
  b = applyResult(b, r0[0].id, 3, 0); // seed1 beats seed4
  b = applyResult(b, r0[1].id, 2, 0);
  let fin = b.matches.find((m) => m.round === 1)!;
  const before = fin.home_id;
  b = applyResult(b, fin.id, 1, 0);
  check("final decided a champion", b.tournament.status === "complete");

  // now flip the first semi
  const s0 = b.matches.find((m) => m.id === r0[0].id)!;
  b = applyResult(b, s0.id, 0, 3);
  fin = b.matches.find((m) => m.round === 1)!;
  check("final's home slot was replaced", fin.home_id !== before, { before, after: fin.home_id });
  check("final's stale score was wiped", fin.home_score === null && fin.away_score === null, fin);
  check("tournament reopened", b.tournament.status === "active" && b.tournament.champion_id === null);
}

console.log("\n=== GROUP RESULT EDIT REFLOWS KNOCKOUT ===");
{
  let b = makeBundle("groups_knockout", 8, { groupCount: 2, advancePerGroup: 2 });
  for (const m of b.matches.filter((x) => x.bracket === "group")) {
    const live = b.matches.find((x) => x.id === m.id)!;
    if (live.status === "ready") b = applyResult(b, live.id, 2, 1);
  }
  const ko = b.matches.filter((m) => m.bracket === "winners" && m.round === 0);
  check("knockout slots filled after group stage", ko.every((m) => m.home_id && m.away_id), ko.map((m) => [m.home_id, m.away_id]));
  check("knockout is playable", ko.every((m) => m.status === "ready"));
}

console.log(`\n${failures === 0 ? "ALL PASS" : `${failures} FAILURE(S)`}\n`);
process.exit(failures === 0 ? 0 : 1);
