import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

/**
 * Supabase is migrating its client-side key from the legacy JWT `anon` key to
 * the newer `sb_publishable_...` format. Both are safe to ship in the browser
 * bundle and both resolve to the `anon` Postgres role, so either works here —
 * we just read whichever one is set.
 */
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

const looksLikePlaceholder = (value: string) =>
  value.includes("YOUR-") || value.includes("your-");

/**
 * The .env.local shipped with the repo holds obvious placeholders. Until they
 * are swapped for real credentials we fall back to on-device storage rather
 * than firing doomed requests at a host that does not exist.
 */
export const isSupabaseConfigured =
  url.startsWith("https://") &&
  !looksLikePlaceholder(url) &&
  publishableKey.length > 20 &&
  !looksLikePlaceholder(publishableKey);

let cached: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase is not configured — set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local",
    );
  }
  // no sign-in anywhere in the app, so there is no session worth persisting
  cached ??= createClient(url, publishableKey, { auth: { persistSession: false } });
  return cached;
}
