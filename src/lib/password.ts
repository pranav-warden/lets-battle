/**
 * Password handling for the on-device (no Supabase) backend, plus the
 * per-tab cache of passwords the user has already typed.
 *
 * When Supabase is configured the real check happens in Postgres and none of
 * the hashing here is involved — see supabase/schema.sql.
 */

const UNLOCK_KEY = "lets-battle.unlocked.v1";
const PBKDF2_ITERATIONS = 210_000;

export class WrongPasswordError extends Error {
  constructor() {
    super("That password doesn't match.");
    this.name = "WrongPasswordError";
  }
}

export interface LocalCredential {
  salt: string;
  hash: string;
}

const toHex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function derive(password: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const salt = Uint8Array.from(
    saltHex.match(/.{2}/g)!.map((byte) => parseInt(byte, 16)),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(bits);
}

export async function hashPassword(password: string): Promise<LocalCredential> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  return { salt, hash: await derive(password, salt) };
}

export async function verifyPassword(
  password: string,
  credential: LocalCredential,
): Promise<boolean> {
  const candidate = await derive(password, credential.salt);
  // length-independent comparison; both are fixed-length hex digests
  let diff = candidate.length ^ credential.hash.length;
  for (let i = 0; i < candidate.length && i < credential.hash.length; i++) {
    diff |= candidate.charCodeAt(i) ^ credential.hash.charCodeAt(i);
  }
  return diff === 0;
}

/* -------------------------------------------------------------------------- */
/* per-tab unlock cache                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Passwords the user has already entered this session, so moving between the
 * bracket and the fixture list doesn't re-prompt. Kept in sessionStorage, so
 * it dies with the tab rather than lingering on the device.
 */
function readUnlocked(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.sessionStorage.getItem(UNLOCK_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function rememberPassword(tournamentId: string, password: string): void {
  if (typeof window === "undefined") return;
  const all = readUnlocked();
  all[tournamentId] = password;
  window.sessionStorage.setItem(UNLOCK_KEY, JSON.stringify(all));
}

export function recallPassword(tournamentId: string): string | null {
  return readUnlocked()[tournamentId] ?? null;
}

export function forgetPassword(tournamentId: string): void {
  if (typeof window === "undefined") return;
  const all = readUnlocked();
  delete all[tournamentId];
  window.sessionStorage.setItem(UNLOCK_KEY, JSON.stringify(all));
}
