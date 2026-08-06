"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Lock, LockOpen } from "lucide-react";
import { AppShell, TopBar } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bracket, toRounds } from "./bracket";
import { Fixtures } from "./fixtures";
import { StandingsTable } from "./standings";
import { ScoreDialog } from "./score-dialog";
import { ChampionBanner } from "./champion-banner";
import { PasswordDialog } from "./password-dialog";
import { LockDialog } from "./lock-dialog";
import { getFormat, sportEmoji } from "@/lib/formats";
import {
  getTournament,
  saveTournament,
  setTournamentPassword,
  TournamentNotFoundError,
} from "@/lib/store";
import {
  forgetPassword,
  recallPassword,
  rememberPassword,
  WrongPasswordError,
} from "@/lib/password";
import { applyResult, clearMatchResult, computeStandings } from "@/lib/tournament/engine";
import { groupLetter } from "@/lib/tournament/seeding";
import type { Match, TournamentBundle } from "@/lib/types";

export function TournamentView({ id }: { id: string }) {
  const [bundle, setBundle] = useState<TournamentBundle | null>(null);
  const [missing, setMissing] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openMatch, setOpenMatch] = useState<Match | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [managingLock, setManagingLock] = useState(false);

  /** The password for this tournament, once proven. Null while open/unlocked. */
  const [password, setPassword] = useState<string | null>(() => recallPassword(id));

  const load = useCallback(
    async (secret: string | null) => {
      try {
        const found = await getTournament(id, secret);
        setBundle(found);
        setLocked(false);
        setPassword(secret);
        if (secret) rememberPassword(id, secret);
        return found;
      } catch (e) {
        if (e instanceof WrongPasswordError) {
          forgetPassword(id);
          setLocked(true);
          throw e;
        }
        if (e instanceof TournamentNotFoundError) setMissing(true);
        else setError((e as Error).message);
        return null;
      }
    },
    [id],
  );

  useEffect(() => {
    // a remembered password is tried silently; a wrong one just shows the gate
    void load(recallPassword(id)).catch(() => {});
  }, [id, load]);

  const persist = useCallback(
    async (next: TournamentBundle) => {
      setBundle(next);
      setError(null);
      try {
        await saveTournament(next, password);
      } catch (e) {
        setError(`Couldn't save: ${(e as Error).message}`);
      }
    },
    [password],
  );

  const save = useCallback(
    async (matchId: string, home: number, away: number) => {
      if (!bundle) return;
      try {
        await persist(applyResult(bundle, matchId, home, away));
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [bundle, persist],
  );

  const clear = useCallback(
    async (matchId: string) => {
      if (!bundle) return;
      await persist(clearMatchResult(bundle, matchId));
    },
    [bundle, persist],
  );

  const byId = useMemo(
    () => new Map((bundle?.participants ?? []).map((p) => [p.id, p])),
    [bundle],
  );

  // keep the open dialog pointed at the freshest copy of its match
  const liveMatch = useMemo(
    () => (openMatch ? bundle?.matches.find((m) => m.id === openMatch.id) ?? null : null),
    [openMatch, bundle],
  );

  if (missing) {
    return (
      <AppShell>
        <TopBar back="/" title="Not found" />
        <Card className="px-6 py-12 text-center">
          <p className="font-semibold">This tournament isn&rsquo;t here.</p>
          <p className="mt-1 text-sm text-muted-ink">
            It may have been deleted, or created on another device.
          </p>
          <Button asChild variant="secondary" className="mt-5">
            <Link href="/">Back to your tournaments</Link>
          </Button>
        </Card>
      </AppShell>
    );
  }

  if (locked && !bundle) {
    return (
      <AppShell>
        <TopBar back="/" title="Locked" />
        <Card className="flex flex-col items-center px-6 py-12 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-pitch-850">
            <Lock className="size-6 text-volt-400" />
          </div>
          <p className="display text-lg">This tournament is protected</p>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted-ink">
            Enter its password to see the draw, the tables and the results.
          </p>
          <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={() => setUnlocking(true)}>
            <Lock /> Unlock
          </Button>
        </Card>

        <PasswordDialog
          open={unlocking}
          title="Unlock tournament"
          confirmLabel="Unlock"
          onCancel={() => setUnlocking(false)}
          onSubmit={async (entered) => {
            await load(entered);
            setUnlocking(false);
          }}
        />
      </AppShell>
    );
  }

  if (!bundle) {
    return (
      <AppShell>
        <TopBar back="/" />
        <div className="flex items-center gap-2 py-16 text-muted-ink">
          <Loader2 className="size-4 animate-spin" /> Loading tournament…
        </div>
      </AppShell>
    );
  }

  const { tournament, participants, matches } = bundle;
  const format = getFormat(tournament.format);
  const champion = tournament.champion_id ? byId.get(tournament.champion_id) : undefined;

  const scheduled = matches.filter((m) => m.status !== "void");
  const played = scheduled.filter((m) => m.status === "complete");
  const progress = scheduled.length ? Math.round((played.length / scheduled.length) * 100) : 0;

  const groupMatches = matches.filter((m) => m.bracket === "group");
  const leagueMatches = matches.filter((m) => m.bracket === "league");
  const winners = matches.filter((m) => m.bracket === "winners");
  const losers = matches.filter((m) => m.bracket === "losers");
  const grandFinals = matches.filter((m) => m.bracket === "grand_final" && m.status !== "void");

  const hasGroups = groupMatches.length > 0;
  const hasLeague = leagueMatches.length > 0;
  const hasBracket = winners.length > 0;
  const isDouble = tournament.format === "double_elimination";

  const tabs = [
    hasGroups && { value: "groups", label: "Groups" },
    hasLeague && { value: "table", label: "Table" },
    hasBracket && { value: "bracket", label: isDouble ? "Brackets" : "Bracket" },
    { value: "fixtures", label: "Fixtures" },
  ].filter(Boolean) as { value: string; label: string }[];

  return (
    <AppShell>
      <TopBar
        back="/"
        title={
          <span className="flex items-center gap-2">
            <span aria-hidden>{sportEmoji(tournament.sport)}</span>
            <span className="truncate">{tournament.name}</span>
          </span>
        }
        subtitle={`${tournament.sport} · ${format.name} · ${tournament.participant_count} entrants`}
        action={
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              tournament.is_protected ? "Change or remove password" : "Add a password"
            }
            title={tournament.is_protected ? "Password protected" : "Not protected"}
            onClick={() => setManagingLock(true)}
          >
            {tournament.is_protected ? (
              <Lock className="text-volt-400" />
            ) : (
              <LockOpen />
            )}
          </Button>
        }
      />

      {champion ? (
        <ChampionBanner
          name={champion.name}
          sport={tournament.sport}
          tournament={tournament.name}
        />
      ) : null}

      <Card className="mb-6 p-4">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Badge tone={tournament.status === "complete" ? "gold" : "live"}>
              {tournament.status === "complete" ? (
                "Complete"
              ) : (
                <>
                  <span className="live-dot size-1.5 rounded-full bg-volt-400" /> In
                  progress
                </>
              )}
            </Badge>
            <span className="tabular text-sm text-muted-ink">
              {played.length} of {scheduled.length} played
            </span>
          </div>
          <span className="tabular display text-lg">{progress}%</span>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-pitch-800"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Matches played"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-volt-500 to-volt-300 transition-[width] duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </Card>

      {error ? (
        <Card className="mb-4 border-red-500/30 bg-red-500/[0.07] p-4">
          <p className="text-sm text-red-300">{error}</p>
        </Card>
      ) : null}

      <Tabs defaultValue={tabs[0].value}>
        <TabsList>
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {hasGroups ? (
          <TabsContent value="groups">
            <div className="grid gap-4 lg:grid-cols-2">
              {Array.from({ length: tournament.group_count }, (_, g) => {
                const letter = groupLetter(g);
                return (
                  <StandingsTable
                    key={letter}
                    caption={`Group ${letter}`}
                    qualifyCount={tournament.advance_per_group}
                    rows={computeStandings(participants, matches, letter)}
                  />
                );
              })}
            </div>
          </TabsContent>
        ) : null}

        {hasLeague ? (
          <TabsContent value="table">
            <StandingsTable
              caption={tournament.name}
              rows={computeStandings(participants, matches, null)}
            />
          </TabsContent>
        ) : null}

        {hasBracket ? (
          <TabsContent value="bracket">
            {isDouble ? (
              <div className="space-y-8">
                <BracketSection title="Winners bracket">
                  <Bracket
                    rounds={toRounds(winners)}
                    byId={byId}
                    onOpen={setOpenMatch}
                    codes="winners"
                  />
                </BracketSection>
                {losers.length > 0 ? (
                  <BracketSection title="Losers bracket">
                    <Bracket
                      rounds={toRounds(losers)}
                      byId={byId}
                      onOpen={setOpenMatch}
                      codes="losers"
                    />
                  </BracketSection>
                ) : null}
                {grandFinals.length > 0 ? (
                  <BracketSection title="Grand final">
                    <div className="grid gap-3 sm:max-w-md">
                      <Fixtures matches={grandFinals} byId={byId} onOpen={setOpenMatch} />
                    </div>
                  </BracketSection>
                ) : null}
              </div>
            ) : (
              <>
                {hasGroups ? (
                  <p className="mb-3 text-xs leading-relaxed text-faint-ink">
                    Slots fill in automatically once every match in the relevant
                    group has been played.
                  </p>
                ) : null}
                <Bracket rounds={toRounds(winners)} byId={byId} onOpen={setOpenMatch} />
              </>
            )}
          </TabsContent>
        ) : null}

        <TabsContent value="fixtures">
          <Fixtures matches={matches} byId={byId} onOpen={setOpenMatch} />
        </TabsContent>
      </Tabs>

      <ScoreDialog
        match={liveMatch}
        byId={byId}
        sport={tournament.sport}
        onClose={() => setOpenMatch(null)}
        onSave={save}
        onClear={clear}
      />

      <LockDialog
        open={managingLock}
        isProtected={tournament.is_protected}
        onCancel={() => setManagingLock(false)}
        onSave={async (next) => {
          await setTournamentPassword(id, password, next);
          if (next) rememberPassword(id, next);
          else forgetPassword(id);
          setPassword(next);
          setBundle({
            ...bundle,
            tournament: { ...tournament, is_protected: Boolean(next) },
          });
          setManagingLock(false);
        }}
      />
    </AppShell>
  );
}

function BracketSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-faint-ink">
        {title}
      </h3>
      {children}
    </section>
  );
}
