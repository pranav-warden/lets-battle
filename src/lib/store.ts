import { isSupabaseConfigured, supabase } from "./supabase";
import { propagate } from "./tournament/engine";
import {
  hashPassword,
  verifyPassword,
  WrongPasswordError,
  type LocalCredential,
} from "./password";
import type { Match, Participant, Tournament, TournamentBundle } from "./types";

const LOCAL_KEY = "lets-battle.tournaments.v1";

export const storageBackend = (): "supabase" | "local" =>
  isSupabaseConfigured ? "supabase" : "local";

export class TournamentNotFoundError extends Error {
  constructor() {
    super("That tournament no longer exists.");
    this.name = "TournamentNotFoundError";
  }
}

export class SchemaOutOfDateError extends Error {
  constructor() {
    super(
      "This database is missing the password-protection schema. Run supabase/schema.sql in the Supabase SQL editor, then reload.",
    );
    this.name = "SchemaOutOfDateError";
  }
}

/**
 * Turns a PostgREST error into something the UI can act on. `app_assert_access`
 * raises WRONG_PASSWORD / TOURNAMENT_NOT_FOUND by name; a missing function or
 * column means schema.sql has not been applied yet.
 */
function translate(message: string, code?: string): Error {
  if (message.includes("WRONG_PASSWORD")) return new WrongPasswordError();
  if (message.includes("TOURNAMENT_NOT_FOUND")) return new TournamentNotFoundError();

  const missingFunction = code === "PGRST202" || /Could not find the function/i.test(message);
  const missingColumn = code === "42703" || /column .* does not exist/i.test(message);
  if (missingFunction || missingColumn) return new SchemaOutOfDateError();

  return new Error(message);
}

/* -------------------------------------------------------------------------- */
/* on-device fallback                                                          */
/* -------------------------------------------------------------------------- */

interface LocalRecord extends TournamentBundle {
  credential?: LocalCredential;
}

function readLocal(): LocalRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as LocalRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(records: LocalRecord[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(records));
}

function findLocal(id: string): LocalRecord {
  const found = readLocal().find((b) => b.tournament.id === id);
  if (!found) throw new TournamentNotFoundError();
  return found;
}

async function assertLocalAccess(
  record: LocalRecord,
  password: string | null,
): Promise<void> {
  if (!record.credential) return;
  if (!password || !(await verifyPassword(password, record.credential))) {
    throw new WrongPasswordError();
  }
}

/* -------------------------------------------------------------------------- */
/* public API                                                                  */
/* -------------------------------------------------------------------------- */

export async function listTournaments(): Promise<Tournament[]> {
  if (!isSupabaseConfigured) {
    return readLocal()
      .map((b) => ({ ...b.tournament, is_protected: Boolean(b.credential) }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  // `password_hash` is not granted to the anon role, so it cannot be selected
  const { data, error } = await supabase()
    .from("tournaments")
    .select(
      "id,name,sport,format,participant_count,group_count,advance_per_group,status,champion_id,created_at,is_protected",
    )
    .order("created_at", { ascending: false });
  if (error) throw translate(error.message, error.code);
  return (data ?? []) as Tournament[];
}

/**
 * Loads a tournament. Throws `WrongPasswordError` when the tournament is
 * protected and the password is missing or wrong — with Supabase configured
 * that refusal comes from Postgres, which never sends the rows at all.
 */
export async function getTournament(
  id: string,
  password: string | null = null,
): Promise<TournamentBundle> {
  if (!isSupabaseConfigured) {
    const record = findLocal(id);
    await assertLocalAccess(record, password);
    return propagate({
      tournament: { ...record.tournament, is_protected: Boolean(record.credential) },
      participants: record.participants,
      matches: record.matches,
    });
  }

  const { data, error } = await supabase().rpc("fetch_tournament", {
    p_id: id,
    p_password: password,
  });
  if (error) throw translate(error.message, error.code);

  const bundle = data as {
    tournament: Tournament | null;
    participants: Participant[];
    matches: Match[];
  } | null;
  // belt and braces: the function raises for a missing tournament, but never
  // hand a null tournament to propagate()
  if (!bundle?.tournament) throw new TournamentNotFoundError();

  return propagate(bundle as TournamentBundle);
}

export async function createTournament(
  bundle: TournamentBundle,
  password: string | null = null,
): Promise<void> {
  const trimmed = password?.trim() ? password : null;

  if (!isSupabaseConfigured) {
    const credential = trimmed ? await hashPassword(trimmed) : undefined;
    writeLocal([
      { ...bundle, tournament: { ...bundle.tournament, is_protected: Boolean(credential) }, credential },
      ...readLocal(),
    ]);
    return;
  }

  const { error } = await supabase().rpc("create_tournament", {
    p_payload: bundle,
    p_password: trimmed,
  });
  if (error) throw translate(error.message, error.code);
}

/**
 * Persist a bundle after a result changed. Propagation can touch many matches
 * at once (walkovers, group qualifiers, an invalidated bracket), so the whole
 * match set is written back rather than a single row.
 */
export async function saveTournament(
  bundle: TournamentBundle,
  password: string | null = null,
): Promise<void> {
  if (!isSupabaseConfigured) {
    const all = readLocal();
    const at = all.findIndex((b) => b.tournament.id === bundle.tournament.id);
    if (at === -1) throw new TournamentNotFoundError();
    await assertLocalAccess(all[at], password);
    all[at] = { ...all[at], ...bundle };
    writeLocal(all);
    return;
  }

  const { error } = await supabase().rpc("save_tournament", {
    p_id: bundle.tournament.id,
    p_password: password,
    p_status: bundle.tournament.status,
    p_champion: bundle.tournament.champion_id,
    p_matches: bundle.matches,
  });
  if (error) throw translate(error.message, error.code);
}

export async function deleteTournament(
  id: string,
  password: string | null = null,
): Promise<void> {
  if (!isSupabaseConfigured) {
    const record = findLocal(id);
    await assertLocalAccess(record, password);
    writeLocal(readLocal().filter((b) => b.tournament.id !== id));
    return;
  }

  const { error } = await supabase().rpc("delete_tournament", {
    p_id: id,
    p_password: password,
  });
  if (error) throw translate(error.message, error.code);
}

/**
 * Add, change or remove a password. `next` of null or "" removes protection.
 * Changing or removing still requires the current password.
 */
export async function setTournamentPassword(
  id: string,
  current: string | null,
  next: string | null,
): Promise<void> {
  const trimmed = next?.trim() ? next : null;

  if (!isSupabaseConfigured) {
    const all = readLocal();
    const at = all.findIndex((b) => b.tournament.id === id);
    if (at === -1) throw new TournamentNotFoundError();
    await assertLocalAccess(all[at], current);
    const credential = trimmed ? await hashPassword(trimmed) : undefined;
    all[at] = {
      ...all[at],
      credential,
      tournament: { ...all[at].tournament, is_protected: Boolean(credential) },
    };
    writeLocal(all);
    return;
  }

  const { error } = await supabase().rpc("set_tournament_password", {
    p_id: id,
    p_current: current,
    p_new: trimmed,
  });
  if (error) throw translate(error.message, error.code);
}
