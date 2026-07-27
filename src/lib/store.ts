import { isSupabaseConfigured, supabase } from "./supabase";
import { propagate } from "./tournament/engine";
import type { Match, Participant, Tournament, TournamentBundle } from "./types";

const LOCAL_KEY = "lets-battle.tournaments.v1";

export const storageBackend = (): "supabase" | "local" =>
  isSupabaseConfigured ? "supabase" : "local";

/* -------------------------------------------------------------------------- */
/* on-device fallback                                                          */
/* -------------------------------------------------------------------------- */

function readLocal(): TournamentBundle[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as TournamentBundle[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(bundles: TournamentBundle[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(bundles));
}

/* -------------------------------------------------------------------------- */
/* public API                                                                  */
/* -------------------------------------------------------------------------- */

export async function listTournaments(): Promise<Tournament[]> {
  if (!isSupabaseConfigured) {
    return readLocal()
      .map((b) => b.tournament)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  const { data, error } = await supabase()
    .from("tournaments")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Tournament[];
}

export async function getTournament(id: string): Promise<TournamentBundle | null> {
  if (!isSupabaseConfigured) {
    const found = readLocal().find((b) => b.tournament.id === id);
    return found ? propagate(found) : null;
  }

  const client = supabase();
  const [tournament, participants, matches] = await Promise.all([
    client.from("tournaments").select("*").eq("id", id).maybeSingle(),
    client.from("participants").select("*").eq("tournament_id", id).order("seed"),
    client.from("matches").select("*").eq("tournament_id", id),
  ]);

  const failure = tournament.error ?? participants.error ?? matches.error;
  if (failure) throw new Error(failure.message);
  if (!tournament.data) return null;

  return propagate({
    tournament: tournament.data as Tournament,
    participants: (participants.data ?? []) as Participant[],
    matches: (matches.data ?? []) as Match[],
  });
}

export async function createTournament(bundle: TournamentBundle): Promise<void> {
  if (!isSupabaseConfigured) {
    writeLocal([bundle, ...readLocal()]);
    return;
  }

  const client = supabase();
  const inserts = [
    await client.from("tournaments").insert(bundle.tournament),
    await client.from("participants").insert(bundle.participants),
    await client.from("matches").insert(bundle.matches),
  ];
  const failure = inserts.find((r) => r.error)?.error;
  if (failure) throw new Error(failure.message);
}

/**
 * Persist a bundle after a result changed. Propagation can touch many matches
 * at once (walkovers, group qualifiers, an invalidated bracket), so the whole
 * match set is written back rather than a single row.
 */
export async function saveTournament(bundle: TournamentBundle): Promise<void> {
  if (!isSupabaseConfigured) {
    const all = readLocal();
    const at = all.findIndex((b) => b.tournament.id === bundle.tournament.id);
    if (at === -1) all.unshift(bundle);
    else all[at] = bundle;
    writeLocal(all);
    return;
  }

  const client = supabase();
  const results = [
    await client.from("tournaments").update({
      status: bundle.tournament.status,
      champion_id: bundle.tournament.champion_id,
    }).eq("id", bundle.tournament.id),
    await client.from("matches").upsert(bundle.matches),
  ];
  const failure = results.find((r) => r.error)?.error;
  if (failure) throw new Error(failure.message);
}

export async function deleteTournament(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    writeLocal(readLocal().filter((b) => b.tournament.id !== id));
    return;
  }

  // participants and matches cascade from the tournament row
  const { error } = await supabase().from("tournaments").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
