"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LockOpen,
  Minus,
  Plus,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { AppShell, TopBar } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { DrawPreview } from "@/components/tournament/draw-preview";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FORMATS, SPORT_PRESETS } from "@/lib/formats";
import { createTournament } from "@/lib/store";
import { rememberPassword } from "@/lib/password";
import { generateTournament } from "@/lib/tournament/generate";
import { bracketSize } from "@/lib/tournament/seeding";
import { cn } from "@/lib/utils";
import type { TournamentFormat } from "@/lib/types";

const MIN = 2;
const MAX = 64;
const STEPS = ["Sport", "Entrants", "Format"] as const;

export default function NewTournamentPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);

  const [sport, setSport] = useState("Football");
  const [name, setName] = useState("");
  const [count, setCount] = useState(8);
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: 8 }, (_, i) => `Team ${i + 1}`),
  );
  const [format, setFormat] = useState<TournamentFormat>("single_elimination");
  const [groupCount, setGroupCount] = useState(2);
  const [advance, setAdvance] = useState(2);
  const [password, setPassword] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resize(next: number) {
    const size = Math.max(MIN, Math.min(MAX, next));
    setCount(size);
    setNames((prev) =>
      Array.from({ length: size }, (_, i) => prev[i] ?? `Team ${i + 1}`),
    );
  }

  /**
   * Seeding order is what decides the draw, so redrawing means reshuffling the
   * line-up from step two.
   */
  function reshuffle() {
    setNames((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
  }

  const groupOptions = useMemo(
    () => [2, 3, 4, 5, 6, 7, 8].filter((g) => Math.floor(count / g) >= 2),
    [count],
  );

  // keep the group settings inside what the current field size can support
  const safeGroupCount = groupOptions.includes(groupCount)
    ? groupCount
    : (groupOptions[0] ?? 2);
  const smallestGroup = Math.floor(count / safeGroupCount);
  const safeAdvance = Math.min(advance, smallestGroup);

  const cleanNames = useMemo(
    () => names.map((n, i) => n.trim() || `Team ${i + 1}`),
    [names],
  );
  const duplicates = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const n of cleanNames) {
      const key = n.toLowerCase();
      if (seen.has(key)) dupes.add(key);
      seen.add(key);
    }
    return dupes;
  }, [cleanNames]);

  const availableFormats = FORMATS.filter(
    (f) => count >= f.minParticipants && count <= f.maxParticipants,
  );
  const activeFormat = availableFormats.find((f) => f.id === format) ?? availableFormats[0];

  const title = name.trim() || `${sport} Cup`;

  async function create() {
    setSaving(true);
    setError(null);
    try {
      const bundle = generateTournament({
        name: title,
        sport: sport.trim() || "Sport",
        format: activeFormat.id,
        participantNames: cleanNames,
        groupCount: safeGroupCount,
        advancePerGroup: safeAdvance,
      });
      const secret = password.trim() ? password : null;
      await createTournament(bundle, secret);
      // so the creator isn't immediately asked for the password they just set
      if (secret) rememberPassword(bundle.tournament.id, secret);
      router.push(`/t/${bundle.tournament.id}`);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <TopBar
        back={step === 0 ? "/" : undefined}
        title="New tournament"
        subtitle={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`}
        action={
          step > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : undefined
        }
      />

      <div className="mb-6 flex gap-1.5" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={STEPS.length}>
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              i <= step ? "bg-volt-400" : "bg-pitch-800",
            )}
          />
        ))}
      </div>

      {step === 0 ? (
        <StepSport
          sport={sport}
          setSport={setSport}
          name={name}
          setName={setName}
          placeholder={`${sport} Cup`}
          onNext={() => setStep(1)}
        />
      ) : null}

      {step === 1 ? (
        <StepEntrants
          count={count}
          resize={resize}
          names={names}
          setNames={setNames}
          duplicates={duplicates}
          cleanNames={cleanNames}
          onShuffle={reshuffle}
          onNext={() => setStep(2)}
        />
      ) : null}

      {step === 2 ? (
        <StepFormat
          available={availableFormats}
          format={activeFormat.id}
          setFormat={setFormat}
          count={count}
          cleanNames={cleanNames}
          groupOptions={groupOptions}
          groupCount={safeGroupCount}
          setGroupCount={setGroupCount}
          advance={safeAdvance}
          setAdvance={setAdvance}
          smallestGroup={smallestGroup}
          onReshuffle={reshuffle}
          password={password}
          setPassword={setPassword}
          saving={saving}
          error={error}
          onCreate={create}
          title={title}
        />
      ) : null}
    </AppShell>
  );
}

/* -------------------------------------------------------------------------- */

function StepSport({
  sport,
  setSport,
  name,
  setName,
  placeholder,
  onNext,
}: {
  sport: string;
  setSport: (v: string) => void;
  name: string;
  setName: (v: string) => void;
  placeholder: string;
  onNext: () => void;
}) {
  return (
    <div className="space-y-7">
      <div>
        <Label className="mb-3 block">What are you playing?</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SPORT_PRESETS.map((preset) => {
            const active = preset.name.toLowerCase() === sport.trim().toLowerCase();
            return (
              <button
                key={preset.name}
                type="button"
                onClick={() => setSport(preset.name)}
                aria-pressed={active}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left text-sm font-semibold transition-colors",
                  active
                    ? "border-volt-500/50 bg-volt-500/10 text-chalk"
                    : "border-[var(--hairline)] bg-pitch-900/60 text-muted-ink hover:border-[var(--hairline-strong)] hover:text-chalk",
                )}
              >
                <span className="text-xl leading-none" aria-hidden>
                  {preset.emoji}
                </span>
                <span className="truncate">{preset.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <Label htmlFor="sport-custom" className="mb-2 block">
          Or type your own
        </Label>
        <Input
          id="sport-custom"
          value={sport}
          onChange={(e) => setSport(e.target.value)}
          placeholder="Pickleball, Carrom, FIFA 25…"
        />
      </div>

      <div>
        <Label htmlFor="t-name" className="mb-2 block">
          Tournament name
        </Label>
        <Input
          id="t-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={placeholder}
        />
        <p className="mt-2 text-xs text-faint-ink">
          Leave it blank and we&rsquo;ll call it &ldquo;{placeholder}&rdquo;.
        </p>
      </div>

      <Button size="lg" className="w-full" onClick={onNext} disabled={!sport.trim()}>
        Continue <ArrowRight />
      </Button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function StepEntrants({
  count,
  resize,
  names,
  setNames,
  duplicates,
  cleanNames,
  onShuffle,
  onNext,
}: {
  count: number;
  resize: (n: number) => void;
  names: string[];
  setNames: (fn: (prev: string[]) => string[]) => void;
  duplicates: Set<string>;
  cleanNames: string[];
  onShuffle: () => void;
  onNext: () => void;
}) {
  return (
    <div className="space-y-7">
      <div>
        <Label className="mb-3 block">How many are competing?</Label>
        <Card className="flex items-center justify-between p-3">
          <Button
            variant="secondary"
            size="icon"
            aria-label="One fewer entrant"
            onClick={() => resize(count - 1)}
            disabled={count <= MIN}
          >
            <Minus />
          </Button>
          <div className="text-center">
            <p className="display tabular text-5xl leading-none">{count}</p>
            <p className="mt-1 text-xs uppercase tracking-[0.14em] text-faint-ink">
              entrants
            </p>
          </div>
          <Button
            variant="secondary"
            size="icon"
            aria-label="One more entrant"
            onClick={() => resize(count + 1)}
            disabled={count >= MAX}
          >
            <Plus />
          </Button>
        </Card>
        <div className="mt-2 flex flex-wrap gap-2">
          {[4, 8, 12, 16, 32].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => resize(n)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-bold transition-colors",
                count === n
                  ? "border-volt-500/50 bg-volt-500/10 text-volt-300"
                  : "border-[var(--hairline)] text-muted-ink hover:text-chalk",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <Label>Line-up</Label>
          <Button variant="ghost" size="sm" onClick={onShuffle}>
            <Shuffle /> Shuffle seeds
          </Button>
        </div>
        <p className="mb-3 text-xs leading-relaxed text-faint-ink">
          Order is the seeding — the first name is the top seed, and top seeds
          get any first-round byes.
        </p>
        <ul className="space-y-2">
          {names.map((value, i) => {
            const isDupe = duplicates.has(cleanNames[i].toLowerCase());
            return (
              <li key={i} className="flex items-center gap-2.5">
                <span className="tabular w-7 shrink-0 text-center text-sm font-bold text-faint-ink">
                  {i + 1}
                </span>
                <Input
                  value={value}
                  aria-label={`Entrant ${i + 1} name`}
                  onChange={(e) =>
                    setNames((prev) => {
                      const next = [...prev];
                      next[i] = e.target.value;
                      return next;
                    })
                  }
                  className={cn("h-11", isDupe && "border-gold-500/50")}
                />
              </li>
            );
          })}
        </ul>
        {duplicates.size > 0 ? (
          <p className="mt-3 text-xs text-gold-400">
            Two entrants share a name — that still works, but the tables will be
            hard to read.
          </p>
        ) : null}
      </div>

      <Button size="lg" className="w-full" onClick={onNext}>
        Choose a format <ArrowRight />
      </Button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function StepFormat({
  available,
  format,
  setFormat,
  count,
  cleanNames,
  groupOptions,
  groupCount,
  setGroupCount,
  advance,
  setAdvance,
  smallestGroup,
  onReshuffle,
  password,
  setPassword,
  saving,
  error,
  onCreate,
  title,
}: {
  available: typeof FORMATS;
  format: TournamentFormat;
  setFormat: (f: TournamentFormat) => void;
  count: number;
  cleanNames: string[];
  groupOptions: number[];
  groupCount: number;
  setGroupCount: (n: number) => void;
  advance: number;
  setAdvance: (n: number) => void;
  smallestGroup: number;
  onReshuffle: () => void;
  password: string;
  setPassword: (v: string) => void;
  saving: boolean;
  error: string | null;
  onCreate: () => void;
  title: string;
}) {
  const [showDraw, setShowDraw] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const showGroups = format === "groups_knockout" && groupOptions.length > 0;
  const qualifiers = groupCount * advance;

  // Built with the real generator, so the draw shown here is the draw created.
  // Only the seeding order affects it, so the throwaway name/sport are fine.
  const preview = useMemo(() => {
    if (!showGroups || !showDraw) return null;
    try {
      return generateTournament({
        name: "Preview",
        sport: "Preview",
        format: "groups_knockout",
        participantNames: cleanNames,
        groupCount,
        advancePerGroup: advance,
      });
    } catch {
      return null;
    }
  }, [showGroups, showDraw, cleanNames, groupCount, advance]);

  return (
    <div className="space-y-7">
      <div>
        <Label className="mb-3 block">Format</Label>
        <ul className="space-y-2.5">
          {available.map((f) => {
            const active = f.id === format;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => setFormat(f.id)}
                  aria-pressed={active}
                  className={cn(
                    "w-full overflow-hidden rounded-card border text-left transition-colors",
                    active
                      ? "border-volt-500/50 bg-volt-500/[0.07]"
                      : "border-[var(--hairline)] bg-pitch-900/60 hover:border-[var(--hairline-strong)]",
                  )}
                >
                  <div className={`h-1 bg-gradient-to-r ${f.accent}`} />
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="display text-base">{f.name}</p>
                      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-faint-ink">
                        {f.tagline}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-ink">
                      {f.description}
                    </p>
                    {active ? (
                      <p className="mt-2.5 text-xs font-semibold text-volt-300">
                        {formatPreview(f.id, count, groupCount, advance)}
                      </p>
                    ) : null}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {showGroups ? (
        <Card className="space-y-5 p-4">
          <div>
            <Label className="mb-2.5 block">Number of groups</Label>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {groupOptions.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupCount(g)}
                  className={cn(
                    "tabular rounded-xl border px-3 py-2 text-sm font-bold transition-colors",
                    g === groupCount
                      ? "border-volt-500/50 bg-volt-500/10 text-volt-300"
                      : "border-[var(--hairline)] text-muted-ink hover:text-chalk",
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-faint-ink">
              {count} entrants across {groupCount} groups ·{" "}
              {count % groupCount === 0
                ? `${smallestGroup} per group`
                : `${smallestGroup}–${smallestGroup + 1} per group`}
            </p>
          </div>

          <div>
            <Label className="mb-2.5 block">Who advances</Label>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3].filter((a) => a <= smallestGroup).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAdvance(a)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-sm font-bold transition-colors",
                    a === advance
                      ? "border-volt-500/50 bg-volt-500/10 text-volt-300"
                      : "border-[var(--hairline)] text-muted-ink hover:text-chalk",
                  )}
                >
                  Top {a}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-faint-ink">
              {qualifiers} qualify into a {bracketSize(qualifiers)}-slot knockout
              {bracketSize(qualifiers) !== qualifiers
                ? ` (${bracketSize(qualifiers) - qualifiers} bye${bracketSize(qualifiers) - qualifiers === 1 ? "" : "s"})`
                : ""}
              .
            </p>
            {advance >= smallestGroup ? (
              <p className="mt-1.5 text-xs text-gold-400">
                That advances everyone — the group stage would seed the bracket
                rather than knock anybody out.
              </p>
            ) : null}
          </div>

          <div className="border-t border-[var(--hairline)] pt-4">
            <button
              type="button"
              onClick={() => setShowDraw((open) => !open)}
              aria-expanded={showDraw}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Eye className="size-4 text-volt-400" />
                Preview the draw
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  "size-4 shrink-0 text-faint-ink transition-transform",
                  showDraw && "rotate-180",
                )}
              />
            </button>

            {showDraw ? (
              preview ? (
                <div className="mt-4">
                  <DrawPreview bundle={preview} />
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4 w-full"
                    onClick={onReshuffle}
                  >
                    <Shuffle /> Redraw
                  </Button>
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted-ink">
                  Couldn&rsquo;t build a draw from these settings.
                </p>
              )
            ) : (
              <p className="mt-1.5 text-xs text-faint-ink">
                See exactly which entrants land in each group before you commit.
              </p>
            )}
          </div>
        </Card>
      ) : null}

      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Label className="flex items-center gap-2">
              {password.trim() ? (
                <Lock className="size-3.5 text-volt-400" />
              ) : (
                <LockOpen className="size-3.5" />
              )}
              Password
            </Label>
            <p className="mt-1.5 text-xs leading-relaxed text-faint-ink">
              Optional. Set one and the tournament can&rsquo;t be opened, edited
              or deleted without it.
            </p>
          </div>
        </div>
        <div className="relative mt-3">
          <Input
            type={showPassword ? "text" : "password"}
            value={password}
            autoComplete="new-password"
            placeholder="Leave blank to keep it open"
            onChange={(e) => setPassword(e.target.value)}
            className="pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-faint-ink transition-colors hover:text-chalk"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {password.trim() ? (
          <p className="mt-2.5 text-xs leading-relaxed text-gold-400">
            There is no way to recover this — if you lose it, the tournament
            can&rsquo;t be opened again.
          </p>
        ) : null}
      </Card>

      {error ? (
        <Card className="border-red-500/30 bg-red-500/[0.07] p-4">
          <p className="text-sm text-red-300">{error}</p>
        </Card>
      ) : null}

      <div>
        <Button size="lg" className="w-full" onClick={onCreate} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {saving ? "Drawing the bracket…" : `Create ${title}`}
        </Button>
      </div>
    </div>
  );
}

function formatPreview(
  format: TournamentFormat,
  count: number,
  groupCount: number,
  advance: number,
): string {
  if (format === "single_elimination") {
    const size = bracketSize(count);
    const byes = size - count;
    const rounds = Math.log2(size);
    return `${rounds} round${rounds === 1 ? "" : "s"} · ${count - 1} matches${
      byes ? ` · ${byes} bye${byes === 1 ? "" : "s"}` : ""
    }`;
  }
  if (format === "round_robin") {
    const matches = (count * (count - 1)) / 2;
    return `${count - 1} matchdays · ${matches} matches`;
  }
  if (format === "double_elimination") {
    return `${count * 2 - 2} matches plus a grand final`;
  }
  const groupMatches = Array.from({ length: groupCount }, (_, g) => {
    const size = Math.floor(count / groupCount) + (g < count % groupCount ? 1 : 0);
    return (size * (size - 1)) / 2;
  }).reduce((a, b) => a + b, 0);
  const qualifiers = groupCount * advance;
  return `${groupMatches} group matches · ${qualifiers - 1} knockout matches`;
}
