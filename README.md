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
   (Dashboard → SQL → New query).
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

> **Before you make this public:** the shipped schema enables row level security
> with `using (true)` policies, so anyone holding the anon key can read, edit and
> delete any tournament. That is deliberate — it is what lets the app work with
> no sign-in — but if this goes anywhere public, add Supabase Auth, put an
> `owner_id` column on `tournaments`, and replace those policies with ownership
> checks. There is a note to the same effect at the bottom of the schema file.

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

Covers each format across a range of field sizes, checks the draw is
deterministic (the wizard's group preview runs the real generator, so a
non-deterministic draw would make the preview lie), plus 382 randomised
tournaments checking that every bracket resolves, nobody exceeds their allowed
losses, champions are legitimate, and grand-final resets fire.

```bash
npm run typecheck
npm run build
```
