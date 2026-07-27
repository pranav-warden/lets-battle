"use client";

import { Crest } from "./match-card";
import { cn } from "@/lib/utils";
import type { StandingRow } from "@/lib/types";

const FORM_TONE = {
  W: "bg-volt-500/25 text-volt-300",
  D: "bg-pitch-700 text-muted-ink",
  L: "bg-red-500/20 text-red-300",
} as const;

export function StandingsTable({
  rows,
  qualifyCount = 0,
  caption,
}: {
  rows: StandingRow[];
  /** Top N are highlighted as advancing. */
  qualifyCount?: number;
  caption?: string;
}) {
  return (
    <div className="overflow-hidden rounded-card border border-[var(--hairline)] bg-pitch-900/70">
      {caption ? (
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-3.5 py-2.5">
          <p className="display text-sm">{caption}</p>
          {qualifyCount > 0 ? (
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint-ink">
              Top {qualifyCount} advance
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Played / GD / Points always fit; W-D-L join in once there is room. */}
      <div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-[10px] font-bold uppercase tracking-[0.1em] text-faint-ink">
              <th scope="col" className="py-2 pl-3 pr-1.5 text-left font-bold">
                #
              </th>
              <th scope="col" className="py-2 pr-2 text-left font-bold">
                Team
              </th>
              {(["P", "W", "D", "L", "GD", "Pts"] as const).map((h) => (
                <th
                  key={h}
                  scope="col"
                  className={cn(
                    "px-1.5 py-2 text-center font-bold",
                    h === "Pts" && "pr-3 text-volt-300",
                    ["W", "D", "L"].includes(h) && "hidden sm:table-cell",
                  )}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const qualifies = qualifyCount > 0 && row.position <= qualifyCount;
              return (
                <tr
                  key={row.participant_id}
                  className="border-t border-[var(--hairline)]"
                >
                  <td className="relative py-2.5 pl-3 pr-1.5">
                    {qualifies ? (
                      <span
                        aria-hidden
                        className="absolute inset-y-0 left-0 w-[3px] bg-volt-400"
                      />
                    ) : null}
                    <span
                      className={cn(
                        "tabular text-xs font-bold",
                        qualifies ? "text-volt-300" : "text-faint-ink",
                      )}
                    >
                      {row.position}
                    </span>
                  </td>
                  <td className="w-full max-w-0 py-2.5 pr-2">
                    <div className="flex items-center gap-2">
                      <Crest name={row.name} size={20} />
                      <span className="truncate font-semibold">{row.name}</span>
                    </div>
                  </td>
                  <Num>{row.played}</Num>
                  <Num hideOnPhone>{row.won}</Num>
                  <Num hideOnPhone>{row.drawn}</Num>
                  <Num hideOnPhone>{row.lost}</Num>
                  <Num>
                    {row.goal_diff > 0 ? `+${row.goal_diff}` : row.goal_diff}
                  </Num>
                  <td className="tabular px-1.5 py-2.5 pr-3 text-center text-base font-extrabold text-volt-300">
                    {row.points}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {rows.some((r) => r.form.length > 0) ? (
        <div className="space-y-1.5 border-t border-[var(--hairline)] px-3.5 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint-ink">
            Recent form
          </p>
          {rows.map((row) => (
            <div key={row.participant_id} className="flex items-center gap-2">
              <span className="w-24 truncate text-xs text-muted-ink sm:w-36">
                {row.name}
              </span>
              <div className="flex gap-1">
                {row.form.length === 0 ? (
                  <span className="text-xs text-pitch-700">—</span>
                ) : (
                  row.form.map((f, i) => (
                    <span
                      key={i}
                      className={cn(
                        "flex size-4.5 items-center justify-center rounded text-[10px] font-bold",
                        FORM_TONE[f],
                      )}
                    >
                      {f}
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Num({
  children,
  hideOnPhone = false,
}: {
  children: React.ReactNode;
  hideOnPhone?: boolean;
}) {
  return (
    <td
      className={cn(
        "tabular px-1.5 py-2.5 text-center text-muted-ink",
        hideOnPhone && "hidden sm:table-cell",
      )}
    >
      {children}
    </td>
  );
}
