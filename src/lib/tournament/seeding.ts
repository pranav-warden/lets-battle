/** Smallest power of two >= n (minimum 2). */
export function bracketSize(n: number): number {
  let size = 2;
  while (size < n) size *= 2;
  return size;
}

/**
 * Standard bracket seeding order. Returns seed numbers (1-based) in bracket
 * position order, so that seed 1 and seed 2 can only meet in the final.
 *
 *   size 4 -> [1, 4, 2, 3]
 *   size 8 -> [1, 8, 4, 5, 2, 7, 3, 6]
 */
export function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const span = order.length * 2 + 1;
    const next: number[] = [];
    for (const seed of order) {
      next.push(seed, span - seed);
    }
    order = next;
  }
  return order;
}

/** Human label for a knockout round, counted by how many matches it holds. */
export function knockoutRoundLabel(matchesInRound: number): string {
  switch (matchesInRound) {
    case 1:
      return "Final";
    case 2:
      return "Semi-finals";
    case 4:
      return "Quarter-finals";
    case 8:
      return "Round of 16";
    case 16:
      return "Round of 32";
    case 32:
      return "Round of 64";
    default:
      return `Round of ${matchesInRound * 2}`;
  }
}

/**
 * Short code for a knockout match, used both on the bracket cards and inside
 * the "Winner of ..." placeholders so the two always agree.
 */
export function matchCode(matchesInRound: number, slot: number): string {
  if (matchesInRound === 1) return "F";
  if (matchesInRound === 2) return `SF${slot + 1}`;
  if (matchesInRound === 4) return `QF${slot + 1}`;
  return `R${matchesInRound * 2}-${slot + 1}`;
}

/** Double elimination numbers its rounds instead, e.g. W2-3 / L4-1. */
export function bracketCode(
  side: "W" | "L",
  round: number,
  slot: number,
): string {
  return `${side}${round + 1}-${slot + 1}`;
}

/** "A", "B", ... "Z", "AA", ... */
export function groupLetter(index: number): string {
  let label = "";
  let i = index;
  do {
    label = String.fromCharCode(65 + (i % 26)) + label;
    i = Math.floor(i / 26) - 1;
  } while (i >= 0);
  return label;
}

export function ordinal(n: number): string {
  const suffix =
    n % 100 >= 11 && n % 100 <= 13
      ? "th"
      : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
}

/**
 * Round-robin pairings via the circle method. Returns one array per matchday,
 * each holding [homeIndex, awayIndex] pairs. A `null` index means a bye, which
 * the caller should drop.
 */
export function roundRobinRounds(count: number): [number, number][][] {
  const padded = count % 2 === 0 ? count : count + 1;
  const hasBye = padded !== count;
  // index `count` is the phantom bye entrant when the field is odd
  const wheel = Array.from({ length: padded }, (_, i) => i);
  const rounds: [number, number][][] = [];

  for (let r = 0; r < padded - 1; r++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < padded / 2; i++) {
      const home = wheel[i];
      const away = wheel[padded - 1 - i];
      if (hasBye && (home === count || away === count)) continue;
      // alternate home/away each round so the fixture list stays balanced
      pairs.push(r % 2 === 0 ? [home, away] : [away, home]);
    }
    rounds.push(pairs);
    // rotate everything except the first entry
    wheel.splice(1, 0, wheel.pop()!);
  }

  return rounds;
}
