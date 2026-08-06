/**
 * Exercises the on-device backend's password path. Runs with no Supabase env
 * vars set, so `store.ts` takes its localStorage branch.
 */
class MemoryStorage {
  private data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
  removeItem(k: string) { this.data.delete(k); }
  clear() { this.data.clear(); }
}
(globalThis as any).window = {
  localStorage: new MemoryStorage(),
  sessionStorage: new MemoryStorage(),
};

const { generateTournament } = await import("../tournament/generate.ts");
const store = await import("../store.ts");
const pw = await import("../password.ts");
const { applyResult } = await import("../tournament/engine.ts");

let failures = 0;
const check = (label: string, cond: boolean, extra?: unknown) => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}`, cond ? "" : (extra ?? ""));
  if (!cond) failures++;
};
async function throws(label: string, fn: () => Promise<unknown>, name: string) {
  try {
    await fn();
    check(label, false, "did not throw");
  } catch (e) {
    check(label, (e as Error).name === name, `threw ${(e as Error).name}`);
  }
}

const make = (name: string) =>
  generateTournament({
    name,
    sport: "Football",
    format: "single_elimination",
    participantNames: ["A", "B", "C", "D"],
  });

console.log(`backend: ${store.storageBackend()}`);
check("running on the local backend", store.storageBackend() === "local");

console.log("\n-- unprotected tournament --");
{
  const b = make("Open Cup");
  await store.createTournament(b, null);
  const loaded = await store.getTournament(b.tournament.id);
  check("opens with no password", loaded.participants.length === 4);
  check("reports itself unprotected", loaded.tournament.is_protected === false);
  await store.deleteTournament(b.tournament.id);
  await throws("deletes freely", () => store.getTournament(b.tournament.id), "TournamentNotFoundError");
}

console.log("\n-- protected tournament --");
const secret = "correct horse battery";
const b = make("Locked Cup");
const id = b.tournament.id;
await store.createTournament(b, secret);

check("listed as protected", (await store.listTournaments()).find((t) => t.id === id)?.is_protected === true);
await throws("open with no password is refused", () => store.getTournament(id, null), "WrongPasswordError");
await throws("open with wrong password is refused", () => store.getTournament(id, "nope"), "WrongPasswordError");

const opened = await store.getTournament(id, secret);
check("opens with the right password", opened.participants.length === 4);
check("is_protected surfaces on the bundle", opened.tournament.is_protected === true);

console.log("\n-- writes are gated too --");
const firstMatch = opened.matches.find((m) => m.status === "ready")!;
const played = applyResult(opened, firstMatch.id, 3, 1);
await throws("save with no password is refused", () => store.saveTournament(played, null), "WrongPasswordError");
await throws("save with wrong password is refused", () => store.saveTournament(played, "nope"), "WrongPasswordError");
await store.saveTournament(played, secret);
check(
  "save with the right password persists",
  (await store.getTournament(id, secret)).matches.filter((m) => m.status === "complete").length > 0,
);

console.log("\n-- delete is gated --");
await throws("delete with no password is refused", () => store.deleteTournament(id, null), "WrongPasswordError");
await throws("delete with wrong password is refused", () => store.deleteTournament(id, "nope"), "WrongPasswordError");
check("still present after refused deletes", (await store.listTournaments()).some((t) => t.id === id));

console.log("\n-- changing the password --");
await throws(
  "change with wrong current password is refused",
  () => store.setTournamentPassword(id, "nope", "new one"),
  "WrongPasswordError",
);
await store.setTournamentPassword(id, secret, "second secret");
await throws("old password stops working", () => store.getTournament(id, secret), "WrongPasswordError");
check("new password works", (await store.getTournament(id, "second secret")).participants.length === 4);

console.log("\n-- removing the password --");
await store.setTournamentPassword(id, "second secret", null);
check("now opens with none", (await store.getTournament(id, null)).participants.length === 4);
check("reports unprotected", (await store.listTournaments()).find((t) => t.id === id)?.is_protected === false);
await store.deleteTournament(id, null);

console.log("\n-- hashing --");
{
  const cred = await pw.hashPassword("hunter2");
  check("verifies the right password", await pw.verifyPassword("hunter2", cred));
  check("rejects the wrong one", !(await pw.verifyPassword("hunter3", cred)));
  const other = await pw.hashPassword("hunter2");
  check("salts differ per credential", cred.salt !== other.salt && cred.hash !== other.hash);
  check("plaintext is never stored", !JSON.stringify(cred).includes("hunter2"));
}

console.log("\n-- stored bytes contain no plaintext --");
{
  const t = make("Secrecy Cup");
  await store.createTournament(t, "topsecret123");
  const raw = (globalThis as any).window.localStorage.getItem("lets-battle.tournaments.v1");
  check("localStorage holds no plaintext password", !raw.includes("topsecret123"));
  await store.deleteTournament(t.tournament.id, "topsecret123");
}

console.log(`\n${failures === 0 ? "ALL PASS" : `${failures} FAILURE(S)`}\n`);
process.exit(failures === 0 ? 0 : 1);
