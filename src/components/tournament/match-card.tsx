"use client";

import { Lock } from "lucide-react";
import { slotPlaceholder } from "@/lib/tournament/engine";
import { cn, hueFor, initials } from "@/lib/utils";
import type { Match, Participant, SlotName } from "@/lib/types";

export interface MatchCardProps {
  match: Match;
  byId: Map<string, Participant>;
  onOpen?: (match: Match) => void;
  /** Compact rows for the bracket columns; roomier rows for the fixture list. */
  density?: "bracket" | "list";
  /**
   * Overrides the header text. Bracket columns already carry the round name,
   * so they pass the short match code (QF1, W2-3) instead of repeating it.
   */
  label?: string;
  className?: string;
}

export function Crest({ name, size = 22 }: { name: string; size?: number }) {
  const hue = hueFor(name);
  const text = initials(name);
  // shrink the type as the crest gains characters so it never spills out
  const scale = text.length >= 3 ? 0.31 : text.length === 2 ? 0.4 : 0.48;
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        background: `linear-gradient(140deg, oklch(0.62 0.14 ${hue}), oklch(0.42 0.11 ${hue + 28}))`,
        fontSize: size * scale,
      }}
      className="flex shrink-0 items-center justify-center rounded-md font-bold leading-none tracking-tight text-white/95"
    >
      {text}
    </span>
  );
}

function Side({
  match,
  slot,
  byId,
  density,
}: {
  match: Match;
  slot: SlotName;
  byId: Map<string, Participant>;
  density: "bracket" | "list";
}) {
  const id = slot === "home" ? match.home_id : match.away_id;
  const score = slot === "home" ? match.home_score : match.away_score;
  const source = slot === "home" ? match.home_source : match.away_source;
  const person = id ? byId.get(id) : undefined;

  const decided = match.status === "complete" && match.winner_id !== null;
  const isWinner = decided && match.winner_id === id;
  const isLoser = decided && id !== null && match.winner_id !== id;

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 px-2.5",
        density === "bracket" ? "h-9" : "h-11 px-3",
        isLoser && "opacity-45",
      )}
    >
      {person ? (
        <Crest name={person.name} size={density === "bracket" ? 20 : 24} />
      ) : (
        <span
          aria-hidden
          className={cn(
            "shrink-0 rounded-md border border-dashed border-[var(--hairline-strong)]",
            density === "bracket" ? "size-5" : "size-6",
          )}
        />
      )}

      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          density === "bracket" ? "text-[13px]" : "text-sm",
          person
            ? isWinner
              ? "font-bold text-chalk"
              : "font-medium text-chalk"
            : "text-faint-ink italic",
        )}
      >
        {person ? person.name : slotPlaceholder(source)}
      </span>

      {isWinner ? (
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-volt-400" />
      ) : null}

      <span
        className={cn(
          "tabular w-6 shrink-0 text-right font-bold",
          density === "bracket" ? "text-[13px]" : "text-base",
          score === null ? "text-pitch-700" : isWinner ? "text-volt-300" : "text-muted-ink",
        )}
      >
        {score ?? "–"}
      </span>
    </div>
  );
}

export function MatchCard({
  match,
  byId,
  onOpen,
  density = "bracket",
  label: labelOverride,
  className,
}: MatchCardProps) {
  const playable = match.status === "ready" || match.status === "complete";
  const interactive = playable && Boolean(onOpen) && Boolean(match.home_id && match.away_id);

  const homeName = match.home_id ? byId.get(match.home_id)?.name : null;
  const awayName = match.away_id ? byId.get(match.away_id)?.name : null;
  const label =
    match.status === "void"
      ? `${match.round_label} — not played`
      : interactive
        ? `${match.round_label}: ${homeName} versus ${awayName}. ${
            match.status === "complete" ? "Edit the result" : "Enter a result"
          }`
        : `${match.round_label} — waiting on earlier results`;

  const body = (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-2.5 py-1">
        <span className="truncate text-[9px] font-bold uppercase tracking-[0.12em] text-faint-ink">
          {labelOverride ?? match.round_label}
        </span>
        {match.status === "ready" ? (
          <span className="live-dot size-1.5 shrink-0 rounded-full bg-volt-400" />
        ) : match.status === "pending" ? (
          <Lock className="size-2.5 shrink-0 text-pitch-700" />
        ) : null}
      </div>
      <Side match={match} slot="home" byId={byId} density={density} />
      <div className="mx-2.5 h-px bg-[var(--hairline)]" />
      <Side match={match} slot="away" byId={byId} density={density} />
    </>
  );

  const shell = cn(
    "w-full overflow-hidden rounded-xl border bg-pitch-900 text-left transition-colors",
    match.status === "ready"
      ? "border-volt-500/35"
      : match.status === "complete"
        ? "border-[var(--hairline-strong)]"
        : "border-[var(--hairline)] opacity-70",
    interactive && "hover:border-volt-500/60 active:scale-[0.99]",
    className,
  );

  if (match.status === "void") {
    return (
      <div className={cn(shell, "opacity-40")}>
        <div className="flex items-center justify-center px-2.5 py-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint-ink">
          Bye
        </div>
      </div>
    );
  }

  if (!interactive) {
    return (
      <div className={shell} aria-label={label}>
        {body}
      </div>
    );
  }

  return (
    <button type="button" className={shell} onClick={() => onOpen?.(match)} aria-label={label}>
      {body}
    </button>
  );
}
