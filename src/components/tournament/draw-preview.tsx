"use client";

import { Crest } from "./match-card";
import { slotPlaceholder } from "@/lib/tournament/engine";
import { groupLetter, matchCode } from "@/lib/tournament/seeding";
import type { TournamentBundle } from "@/lib/types";

/**
 * Shows the draw a set of wizard options would produce. The bundle handed in
 * comes from the real `generateTournament`, so this is the actual draw rather
 * than a second implementation of the seeding rules that could drift from it.
 */
export function DrawPreview({ bundle }: { bundle: TournamentBundle }) {
  const { tournament, participants, matches } = bundle;

  const groups = Array.from({ length: tournament.group_count }, (_, g) => {
    const letter = groupLetter(g);
    return {
      letter,
      members: participants
        .filter((p) => p.group_name === letter)
        .sort((a, b) => a.seed - b.seed),
    };
  });

  const openers = matches
    .filter((m) => m.bracket === "winners" && m.round === 0)
    .sort((a, b) => a.slot - b.slot);

  return (
    <div className="space-y-5">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {groups.map((group) => (
          <div
            key={group.letter}
            className="overflow-hidden rounded-xl border border-[var(--hairline)] bg-pitch-900/70"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-3 py-2">
              <p className="display text-sm">Group {group.letter}</p>
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint-ink">
                {group.members.length} teams
              </span>
            </div>
            <ul>
              {group.members.map((member, i) => (
                <li
                  key={member.id}
                  className="flex items-center gap-2.5 border-t border-[var(--hairline)] px-3 py-2 first:border-t-0"
                >
                  <span
                    className={
                      i < tournament.advance_per_group
                        ? "tabular w-5 shrink-0 text-[11px] font-bold text-volt-300"
                        : "tabular w-5 shrink-0 text-[11px] font-bold text-faint-ink"
                    }
                  >
                    {member.seed}
                  </span>
                  <Crest name={member.name} size={20} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                    {member.name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <p className="text-[11px] leading-relaxed text-faint-ink">
        Numbers are seeds — groups are drawn snake-style so the strongest
        entrants spread out instead of stacking into one group.
      </p>

      {openers.length > 0 ? (
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-faint-ink">
            First knockout round
          </p>
          <ul className="overflow-hidden rounded-xl border border-[var(--hairline)] bg-pitch-900/70">
            {openers.map((match, i) => (
              <li
                key={match.id}
                className="flex items-center gap-3 border-t border-[var(--hairline)] px-3 py-2.5 first:border-t-0"
              >
                <span className="w-9 shrink-0 text-[10px] font-bold uppercase tracking-[0.1em] text-faint-ink">
                  {matchCode(openers.length, i)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px]">
                  {slotPlaceholder(match.home_source, true)}
                </span>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.1em] text-pitch-700">
                  v
                </span>
                <span className="min-w-0 flex-1 truncate text-right text-[13px]">
                  {slotPlaceholder(match.away_source, true)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
