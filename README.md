# Let's Battle

A mobile-first tournament scorecard builder. Pick a sport, add your entrants,
choose a format — it draws the bracket, runs the tables, and moves winners up as
results come in.

## Formats

| Format | What it does |
| --- | --- |
| **Knockout** | Single elimination. Non-power-of-two fields get first-round byes, handed to the top seeds. |
| **Groups + Knockout** | World Cup style: round-robin groups, then the top finishers cross over into a knockout bracket. The wizard previews the draw before you commit. |
| **League** | Single round-robin, 3 points a win, 1 a draw. |
| **Double Elimination** | Winners and losers brackets, grand final, and a bracket reset if the losers-bracket side wins it. |

## Running it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

It works immediately with no setup — until Supabase credentials are present, the
app saves tournaments to the browser's `localStorage` and shows an "On device"
badge in the header.

## Connecting Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor
   (Dashboard → SQL → New query). It is idempotent — re-run it after pulling
   changes to pick up new functions without losing data. If the app reports
   that the schema is out of date, this is the fix.
3. Put your real values in `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   The older JWT `anon` key also works — set `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   instead and the client picks it up.

4. Restart the dev server. The badge flips to "Supabase".

There is no `@supabase/ssr`, middleware, or server client here on purpose. Those
exist to keep **auth sessions** in sync between server and browser; this app has
no sign-in and reads data from client components, so a plain browser client is
all it needs. Adding auth later is the point at which that scaffolding earns its
place.

Tournaments already saved on-device are not migrated automatically.

## Password protection

Any tournament can be given a password when you create it, or later from the
padlock in its header. Without the password it cannot be opened, edited or
deleted. Leaving it blank keeps the tournament open, which is the default.

**The check runs inside Postgres, not in React.** That distinction matters here:
the publishable key ships in the browser bundle, so a check written in the UI
would be bypassed by anyone who queried the REST API directly. Instead:

- `password_hash` (bcrypt, via `pgcrypto`) is **never granted to clients**. The
  browser only receives a generated `is_protected` boolean, enough to know
  whether to show the gate.
- `participants` and `matches` are not readable by the anon role at all. The
  only way in is `fetch_tournament(id, password)`, a `SECURITY DEFINER`
  function that calls the guard before returning a row.
- `save_tournament`, `delete_tournament` and `set_tournament_password` are
  gated the same way.

So a wrong password does not hide the data — the database never sends it.

Entered passwords are cached in `sessionStorage` for the tab so you aren't
re-prompted while navigating; closing the tab forgets them.

### What this does *not* protect

- **Tournament names and formats stay public.** The home page lists every
  tournament, locked or not — the gate appears when you open one, the way a
  password-protected PDF still shows up in a folder. Only the contents are
  gated, so don't put anything sensitive in a title.
- **Unlocked tournaments remain open to anyone with the anon key** — that is
  what keeps the app usable without sign-in. It also means anyone who can reach
  an unlocked tournament can put a password on it, so set one at creation if it
  matters.
- **There is no rate limiting** on password attempts.
- **On-device mode is not secure.** Without Supabase, tournaments live in
  `localStorage`; the password is PBKDF2-hashed (210k iterations, per-record
  salt) and the UI honours it, but the tournament data sits in plaintext beside
  it and anyone with the device can read it. It's a courtesy lock, not a
  security boundary.

If you need real per-user privacy, that is the point to add Supabase Auth, put
an `owner_id uuid references auth.users` column on `tournaments`, and scope the
policies to the owner.

## How it fits together

```
src/lib/tournament/
  seeding.ts    bracket sizes, seed order, round-robin circle method, labels
  generate.ts   builds a tournament: participants, groups, brackets, routing
  engine.ts     applies results, propagates winners, computes standings
src/lib/store.ts    Supabase / localStorage adapter behind one interface
src/components/tournament/
  bracket.tsx   the bracket layout and its connector geometry
  ...
```

Every match records where its winner and loser go next (`win_to_match`,
`lose_to_match`). `propagate()` is a pure fixpoint over the stored results — it
re-derives every downstream slot, auto-advances byes and walkovers, resolves
group qualifiers once a group finishes, and decides the champion. Because it is
pure, editing an old result correctly rewrites everything that followed from it
instead of leaving a stale bracket behind.

## Tests

```bash
npm test
```

Covers each format across a range of field sizes, the on-device password path
(open, save, delete, change and remove — each refused without the right
password), checks the draw is deterministic (the wizard's group preview runs
the real generator, so a non-deterministic draw would make the preview lie),
plus 382 randomised
tournaments checking that every bracket resolves, nobody exceeds their allowed
losses, champions are legitimate, and grand-final resets fire.

```bash
npm run typecheck
npm run build
```
