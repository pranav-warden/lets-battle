"use client";

import { MatchCard } from "./match-card";
import { Card } from "@/components/ui/card";
import type { Match, Participant } from "@/lib/types";

/**
 * Flat, chronological fixture list — the fastest way to punch in a score on a
 * phone, where the bracket needs two-dimensional scrolling.
 */
export function Fixtures({
  matches,
  byId,
  onOpen,
}: {
  matches: Match[];
  byId: Map<string, Participant>;
  onOpen: (match: Match) => void;
}) {
  const playable = matches.filter((m) => m.status !== "void");

  if (playable.length === 0) {
    return (
      <Card className="px-6 py-10 text-center text-sm text-muted-ink">
        Nothing scheduled yet.
      </Card>
    );
  }

  // preserve generation order, but keep each round's fixtures together
  const groups: { label: string; matches: Match[] }[] = [];
  for (const match of playable) {
    const last = groups[groups.length - 1];
    if (last && last.label === match.round_label) last.matches.push(match);
    else groups.push({ label: match.round_label, matches: [match] });
  }

  return (
    <div className="space-y-6">
      {groups.map((group, i) => {
        const done = group.matches.filter((m) => m.status === "complete").length;
        return (
          <section key={`${group.label}-${i}`}>
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-faint-ink">
                {group.label}
              </h3>
              <span className="tabular shrink-0 text-[11px] text-pitch-700">
                {done}/{group.matches.length}
              </span>
            </div>
            <ul className="space-y-2">
              {group.matches.map((match) => (
                <li key={match.id}>
                  <MatchCard
                    match={match}
                    byId={byId}
                    onOpen={onOpen}
                    density="list"
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
