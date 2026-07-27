"use client";

import { MatchCard } from "./match-card";
import { bracketCode, matchCode } from "@/lib/tournament/seeding";
import { cn } from "@/lib/utils";
import type { Match, Participant } from "@/lib/types";

/**
 * Bracket geometry
 *
 * Every column is the same height and splits into one equal cell per match,
 * with the card centred in its cell. That puts match `i` of a round at
 * `(2i+1)/2M` of the height — which is exactly the midpoint of the two cards
 * feeding it in the previous round, so the connectors line up at any size
 * without measuring anything.
 *
 * Connectors are drawn from the feeding side: each card gets a stub reaching
 * halfway into the gutter, and every even-indexed cell carries the vertical
 * that joins its stub to the one below it.
 */

const GUTTER = 34; // px between round columns
const STUB = GUTTER / 2;
const CELL = 110; // min height per match cell — a card is ~94px tall

export function Bracket({
  rounds,
  byId,
  onOpen,
  /** Matches the codes baked into the "Winner of ..." placeholders. */
  codes = "knockout",
  className,
}: {
  rounds: Match[][];
  byId: Map<string, Participant>;
  onOpen: (match: Match) => void;
  codes?: "knockout" | "winners" | "losers";
  className?: string;
}) {
  const live = rounds.filter((r) => r.length > 0);
  if (live.length === 0) return null;

  const codeFor = (round: number, slot: number, inRound: number) =>
    codes === "knockout"
      ? matchCode(inRound, slot)
      : bracketCode(codes === "winners" ? "W" : "L", round, slot);

  return (
    <div className={cn("bracket-scroll -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <div
        className="flex items-stretch"
        style={{ gap: GUTTER, minHeight: live[0].length * CELL }}
      >
        {live.map((round, columnIndex) => {
          const isLast = columnIndex === live.length - 1;
          return (
            <div
              key={columnIndex}
              className="flex min-w-[210px] flex-1 flex-col sm:min-w-[228px]"
            >
              <p className="mb-2 truncate text-center text-[10px] font-bold uppercase tracking-[0.16em] text-faint-ink">
                {round[0]?.round_label}
              </p>
              <div className="flex flex-1 flex-col">
                {round.map((match, i) => (
                  <div
                    key={match.id}
                    className="relative flex flex-1 items-center"
                    style={{ minHeight: CELL }}
                  >
                    {/* stub reaching back toward the previous round */}
                    {columnIndex > 0 ? (
                      <span
                        aria-hidden
                        className="absolute top-1/2 h-px bg-[var(--hairline-strong)]"
                        style={{ left: -STUB, width: STUB }}
                      />
                    ) : null}

                    {/* stub reaching forward, plus the vertical join on pair tops */}
                    {!isLast ? (
                      <>
                        <span
                          aria-hidden
                          className="absolute top-1/2 h-px bg-[var(--hairline-strong)]"
                          style={{ right: -STUB, width: STUB }}
                        />
                        {i % 2 === 0 && i + 1 < round.length ? (
                          <span
                            aria-hidden
                            className="absolute top-1/2 h-full w-px bg-[var(--hairline-strong)]"
                            style={{ right: -STUB }}
                          />
                        ) : null}
                      </>
                    ) : null}

                    <MatchCard
                      match={match}
                      byId={byId}
                      onOpen={onOpen}
                      label={codeFor(columnIndex, i, round.length)}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Groups a flat match list into rounds, ordered by round then slot. */
export function toRounds(matches: Match[]): Match[][] {
  if (matches.length === 0) return [];
  const max = Math.max(...matches.map((m) => m.round));
  return Array.from({ length: max + 1 }, (_, r) =>
    matches.filter((m) => m.round === r).sort((a, b) => a.slot - b.slot),
  );
}
