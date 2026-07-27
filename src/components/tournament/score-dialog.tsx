"use client";

import { useEffect, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Crest } from "./match-card";
import { allowsDraw } from "@/lib/tournament/engine";
import { scoreLabel } from "@/lib/formats";
import { cn } from "@/lib/utils";
import type { Match, Participant } from "@/lib/types";

export function ScoreDialog({
  match,
  byId,
  sport,
  onClose,
  onSave,
  onClear,
}: {
  match: Match | null;
  byId: Map<string, Participant>;
  sport: string;
  onClose: () => void;
  onSave: (matchId: string, home: number, away: number) => Promise<void> | void;
  onClear: (matchId: string) => Promise<void> | void;
}) {
  const [home, setHome] = useState(0);
  const [away, setAway] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!match) return;
    setHome(match.home_score ?? 0);
    setAway(match.away_score ?? 0);
    setBusy(false);
  }, [match]);

  if (!match) return null;

  const homeName = match.home_id ? byId.get(match.home_id)?.name ?? "—" : "—";
  const awayName = match.away_id ? byId.get(match.away_id)?.name ?? "—" : "—";
  const drawOk = allowsDraw(match);
  const isDraw = home === away;
  const blocked = isDraw && !drawOk;

  async function save() {
    if (blocked || !match) return;
    setBusy(true);
    try {
      await onSave(match.id, home, away);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (!match) return;
    setBusy(true);
    try {
      await onClear(match.id);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={match.round_label} description={scoreLabel(sport)}>
        <div className="space-y-3">
          <ScoreRow
            name={homeName}
            value={home}
            onChange={setHome}
            leading={!isDraw && home > away}
          />
          <div className="flex items-center gap-3 px-1">
            <span className="h-px flex-1 bg-[var(--hairline)]" />
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-faint-ink">
              versus
            </span>
            <span className="h-px flex-1 bg-[var(--hairline)]" />
          </div>
          <ScoreRow
            name={awayName}
            value={away}
            onChange={setAway}
            leading={!isDraw && away > home}
          />
        </div>

        {blocked ? (
          <p className="mt-4 rounded-xl border border-gold-500/30 bg-gold-500/[0.08] px-3.5 py-2.5 text-xs leading-relaxed text-gold-400">
            This is a knockout tie, so it needs a winner. If they finished level
            on the day, enter the result after extra time or penalties.
          </p>
        ) : null}

        <div className="mt-6 flex gap-2">
          {match.status === "complete" ? (
            <Button variant="danger" size="lg" onClick={clear} disabled={busy}>
              <Trash2 />
              <span className="sr-only">Clear result</span>
            </Button>
          ) : null}
          <Button size="lg" className="flex-1" onClick={save} disabled={blocked || busy}>
            {match.status === "complete" ? "Update result" : "Save result"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ScoreRow({
  name,
  value,
  onChange,
  leading,
}: {
  name: string;
  value: number;
  onChange: (n: number) => void;
  leading: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-3 transition-colors",
        leading ? "border-volt-500/40 bg-volt-500/[0.07]" : "border-[var(--hairline)]",
      )}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <Crest name={name} size={26} />
        <span className="min-w-0 flex-1 truncate font-bold">{name}</span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="secondary"
          size="icon"
          aria-label={`Decrease ${name} score`}
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={value <= 0}
        >
          <Minus />
        </Button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={999}
          aria-label={`${name} score`}
          value={value}
          onChange={(e) => {
            const next = Number(e.target.value);
            onChange(Number.isFinite(next) ? Math.max(0, Math.min(999, Math.trunc(next))) : 0);
          }}
          className="tabular display w-24 rounded-xl border border-[var(--hairline-strong)] bg-pitch-850 py-2 text-center text-3xl text-chalk [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <Button
          variant="secondary"
          size="icon"
          aria-label={`Increase ${name} score`}
          onClick={() => onChange(Math.min(999, value + 1))}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
}
