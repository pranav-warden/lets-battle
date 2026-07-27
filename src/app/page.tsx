"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HardDrive, Loader2, Plus, Trophy } from "lucide-react";
import { AppShell, Wordmark } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getFormat, sportEmoji } from "@/lib/formats";
import { deleteTournament, listTournaments, storageBackend } from "@/lib/store";
import type { Tournament } from "@/lib/types";

export default function HomePage() {
  const [tournaments, setTournaments] = useState<Tournament[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [backend, setBackend] = useState<"supabase" | "local">("local");

  useEffect(() => {
    setBackend(storageBackend());
    listTournaments()
      .then(setTournaments)
      .catch((e: Error) => {
        setError(e.message);
        setTournaments([]);
      });
  }, []);

  async function remove(id: string) {
    const previous = tournaments ?? [];
    setTournaments(previous.filter((t) => t.id !== id));
    try {
      await deleteTournament(id);
    } catch (e) {
      setTournaments(previous);
      setError((e as Error).message);
    }
  }

  return (
    <AppShell>
      <header className="flex items-center justify-between pb-8 pt-4">
        <Wordmark />
        <Badge tone={backend === "supabase" ? "done" : "muted"}>
          {backend === "supabase" ? "Supabase" : (
            <>
              <HardDrive className="size-3" /> On device
            </>
          )}
        </Badge>
      </header>

      <section className="mb-8">
        <h1 className="display text-3xl leading-[1.05] sm:text-4xl">
          Every tournament,
          <br />
          <span className="text-volt-400">one scoreboard.</span>
        </h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-ink">
          Pick a sport, add your players, choose a format. We&rsquo;ll draw the
          bracket, run the tables and move the winners up as results land.
        </p>
        <Button asChild size="lg" className="mt-5 w-full sm:w-auto">
          <Link href="/new">
            <Plus /> Build a tournament
          </Link>
        </Button>
      </section>

      {backend === "local" ? (
        <Card className="mb-6 border-gold-500/25 bg-gold-500/[0.06] p-4">
          <p className="text-sm leading-relaxed text-muted-ink">
            <span className="font-semibold text-gold-400">
              Saving to this device.
            </span>{" "}
            Drop your Supabase URL and anon key into{" "}
            <code className="rounded bg-pitch-850 px-1.5 py-0.5 text-[13px] text-chalk">
              .env.local
            </code>{" "}
            and restart to sync across devices.
          </p>
        </Card>
      ) : null}

      {error ? (
        <Card className="mb-6 border-red-500/30 bg-red-500/[0.07] p-4">
          <p className="text-sm text-red-300">{error}</p>
        </Card>
      ) : null}

      <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-faint-ink">
        Your tournaments
      </h2>

      {tournaments === null ? (
        <div className="flex items-center gap-2 py-10 text-muted-ink">
          <Loader2 className="size-4 animate-spin" /> Loading…
        </div>
      ) : tournaments.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 px-6 py-12 text-center">
          <Trophy className="size-8 text-pitch-700" />
          <p className="font-semibold">No tournaments yet</p>
          <p className="max-w-xs text-sm text-muted-ink">
            Your first bracket is about ninety seconds away.
          </p>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {tournaments.map((t) => (
            <li key={t.id}>
              <TournamentCard tournament={t} onDelete={() => remove(t.id)} />
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}

function TournamentCard({
  tournament,
  onDelete,
}: {
  tournament: Tournament;
  onDelete: () => void;
}) {
  const format = getFormat(tournament.format);
  const complete = tournament.status === "complete";

  return (
    <Card className="group overflow-hidden transition-colors hover:border-[var(--hairline-strong)]">
      <div className={`h-1 bg-gradient-to-r ${format.accent}`} />
      <Link href={`/t/${tournament.id}`} className="block p-4">
        <div className="flex items-start gap-3">
          <span className="text-2xl leading-none" aria-hidden>
            {sportEmoji(tournament.sport)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="display truncate text-lg leading-tight">
              {tournament.name}
            </p>
            <p className="truncate text-sm text-muted-ink">
              {tournament.sport} · {tournament.participant_count} entrants
            </p>
          </div>
          {complete ? (
            <Badge tone="gold">
              <Trophy className="size-3" /> Done
            </Badge>
          ) : (
            <Badge tone="live">
              <span className="live-dot size-1.5 rounded-full bg-volt-400" />
              Live
            </Badge>
          )}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Badge>{format.name}</Badge>
          <span className="text-xs text-faint-ink">
            {new Date(tournament.created_at).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
            })}
          </span>
        </div>
      </Link>
      <div className="border-t border-[var(--hairline)] px-2 py-1.5 text-right">
        <Button
          variant="ghost"
          size="sm"
          className="text-xs text-faint-ink hover:text-red-300"
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
    </Card>
  );
}
