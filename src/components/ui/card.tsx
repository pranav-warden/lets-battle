import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "relative rounded-card border border-[var(--hairline)] bg-pitch-900/80 backdrop-blur-sm",
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "live" | "done" | "gold" | "muted";
}) {
  const tones = {
    neutral: "bg-pitch-800 text-muted-ink border-[var(--hairline-strong)]",
    live: "bg-volt-500/15 text-volt-300 border-volt-500/30",
    done: "bg-sky-500/12 text-sky-300 border-sky-500/25",
    gold: "bg-gold-500/15 text-gold-400 border-gold-500/30",
    muted: "bg-pitch-850 text-faint-ink border-transparent",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em]",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-faint-ink">
        {children}
      </h2>
      {action}
    </div>
  );
}
