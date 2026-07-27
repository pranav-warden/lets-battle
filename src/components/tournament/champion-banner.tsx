"use client";

import { Trophy } from "lucide-react";
import { Crest } from "./match-card";
import { hueFor } from "@/lib/utils";

export function ChampionBanner({
  name,
  sport,
  tournament,
}: {
  name: string;
  sport: string;
  tournament: string;
}) {
  const hue = hueFor(name);

  return (
    <div
      className="relative mb-6 overflow-hidden rounded-card border border-gold-500/30 p-5"
      style={{
        background: `radial-gradient(120% 140% at 15% 0%, oklch(0.4 0.09 ${hue} / 0.55), transparent 60%), linear-gradient(135deg, oklch(0.3 0.05 85 / 0.6), oklch(0.22 0.03 168 / 0.9))`,
      }}
    >
      <Trophy
        aria-hidden
        className="trophy-glow pointer-events-none absolute -right-4 -top-3 size-28 text-gold-500/20"
      />
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-400">
        {tournament} · Champion
      </p>
      <div className="mt-3 flex items-center gap-3">
        <Crest name={name} size={46} />
        <div className="min-w-0">
          <p className="display truncate text-2xl leading-tight sm:text-3xl">
            {name}
          </p>
          <p className="text-sm text-muted-ink">Winner · {sport}</p>
        </div>
      </div>
    </div>
  );
}
