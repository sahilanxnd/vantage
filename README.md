# Vantage

"Somewhere good, right now." A place recommender that reads the light, the
weather and the hour, and names three real places you can reach.

This is the **base**: navigation, accounts, saved places, a database, and a
working dark 3D map with the fly-to camera move. The AI layer and the weather
layer are not wired yet — the seams where they plug in are marked `TODO`.

## Running it

You need Node 18 or newer.

macOS / Linux:

```bash
cp .env.example .env      # then put a long random string in AUTH_SECRET
npm install
npm run seed              # creates the database and loads 18 places
npm run dev               # http://localhost:3000
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
(Get-Content .env) -replace 'change-me-to-something-long-and-random', ([guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()) | Set-Content .env
npm install
npm run seed
npm run dev
```

There are no native modules to compile, so this works the same on Windows,
macOS and Linux with nothing installed beyond Node.

The database lives in a `vantage-db/` folder, created on first run. There is
no separate migration step yet — tables are declared as
`CREATE TABLE IF NOT EXISTS` in `src/lib/db.ts`, which is fine until the schema
starts changing under real data. Add proper migrations at that point.

To start over, delete the `vantage-db/` folder and run `npm run seed` again.

## What's here

| Route | What it does |
|---|---|
| `/` | Landing page |
| `/signup`, `/login` | Email + password accounts |
| `/onboarding` | The nine preference groups, saved to the user row |
| `/ask` | **The agent.** Ask in plain language, it chains tool calls |
| `/tonight` | Three picks plus everything else |
| `/map` | Dark 3D map, pins, **click a pin to fly to it** |
| `/saved` | Saved places, grouped by want-to-try / been / not-for-me |
| `/spot/[slug]` | Full detail for one place |

API routes live under `src/app/api`: `auth/signup`, `auth/login`,
`auth/logout`, `prefs`, `saved`, `agent`.

Every database call goes through `src/lib/queries.ts`. Pages never touch the
ORM directly, so swapping the database later is one file, not twenty.

## The agent

`/ask` is not a search box with an LLM in front of it. It is a tool-calling
loop, because the interesting requests are *chained*:

> "A crowded bar for Wednesday, cool but not windy, within 25 miles —
> and a liquor store within a mile of it."

The liquor-store search cannot run until a bar has been chosen. So the model
gets tools and decides what to call, reads the result, and calls the next
thing. `src/lib/agent/`:

| File | What it is |
|---|---|
| `run.ts` | The loop, the system prompt, and the model-name error handler |
| `tools.ts` | Tool schemas the model sees, and the dispatcher |
| `places.ts` | OpenStreetMap via Overpass, merged with our curated rows |
| `weather.ts` | Open-Meteo forecast for a time window |
| `geo.ts` | Haversine distance |

**The rule the whole thing rests on:** the model is told it knows nothing about
what exists in the world. A place is real only if a tool returned it in that
conversation, and the name and coordinates must be copied exactly. Without this
you get confident recommendations for restaurants that closed in 2019, and one
of those ends the user's trust permanently.

**The second rule:** the model must finish by calling `present_results`, which
has a required `unverified` field. How crowded somewhere will be, who drinks
there, whether the lighting is good — none of that has a data source. The model
may infer it from what it *can* see, but every inference is listed as a guess,
with what it rests on. The UI renders that list in its own box. An empty
`unverified` list on a subjective question means something has gone wrong.

To use it, put a key from [console.anthropic.com](https://console.anthropic.com)
in `.env` as `ANTHROPIC_API_KEY`. A chained question is roughly six to ten model
calls, so pennies. If `ANTHROPIC_MODEL` is wrong, the error message lists the
model names your key can actually use, rather than making you go and look.

The rest of the site works fine with no key — only `/ask` needs one.

## The map

`src/components/MapView.tsx` is the piece worth reading. It uses
[MapLibre GL JS](https://maplibre.org/) — open source, no API key, no billing.

The fly-to is `map.flyTo()`. Three numbers control how it feels:

- `duration: 2200` — how long the move takes
- `curve: 1.42` — how high the camera arcs on the way over
- `pitch: 66` — how far it tilts once it arrives

Change those first. They are the difference between "cool" and "nauseating",
and the only way to tune them is to fly the same pin twenty times.

The basemap is CARTO's free dark style. Change the whole look without touching
code by setting `NEXT_PUBLIC_MAP_STYLE` to a different style URL. Check CARTO's
terms before you put this in front of real traffic.

Pins are DOM overlays, so they render even if the tile server is slow or
unreachable — the map degrades to a dark background with working pins rather
than a blank screen. `public/offline-style.json` is a minimal no-network style
if you ever want to work on a plane:

```bash
NEXT_PUBLIC_MAP_STYLE=/offline-style.json npm run dev
```

## The database

Drizzle ORM over [PGlite](https://pglite.dev/) — real Postgres compiled to
WebAssembly, running inside the Node process. No database server to install and
no native module to compile, which is the whole reason it's here.

Because it is genuinely Postgres, moving to a hosted database is a driver swap,
not a rewrite:

```bash
npm i postgres
```

```ts
// src/lib/db.ts
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
const database = drizzle(postgres(process.env.DATABASE_URL!), { schema });
```

`schema.ts` is already Postgres (`pgTable`), and nothing in `queries.ts` or any
page changes. Neon and Supabase both have free tiers — you paste a connection
string and go. You'll need this before deploying to Vercel, since its
filesystem doesn't persist between requests.

## What's next, in order

1. **Transit** — "is there a bus home at 2:15am". Agencies publish GTFS feeds,
   free and real. Add it as a `check_transit` tool and the agent will use it
   without any other change. Nobody else answers this question; it is the
   clearest differentiator on the list.
2. **Show the picks on the map** — `/ask` currently links out per place. Pipe
   the results into the existing MapLibre view and fly to the first one.
3. **Streaming** — the loop is synchronous, so a chained question sits on a
   spinner for ~20 seconds. Stream the steps as they happen; the trace is
   interesting to watch and makes the wait feel like work rather than lag.
4. **The ranker** — replace the elevation sort in `/tonight` and `/map` with a
   real score: weather gate, then preference match, then distance.
5. **Sun** — sunset time and azimuth computed locally with SunCalc. No API call,
   and it makes the golden-hour recommendations honest.
6. **Learn from behaviour** — saved / been / not-for-me is already a labelled
   dataset. Feed it back into the ranking.

## Why the config has `serverExternalPackages`

PGlite ships WebAssembly and resolves its own asset paths at runtime. If Next
bundles it, those lookups break with a confusing `ERR_INVALID_ARG_TYPE`. The
one line in `next.config.mjs` tells Next to load it from `node_modules`
instead. Don't remove it.

## A note on the auth

Passwords are bcrypt-hashed and the session is a signed JWT in an httpOnly
cookie. That is fine for a project. Before anything real, add rate limiting on
the login route, email verification, and a password reset flow.

## Fonts

Loaded with a `<link>` in `src/app/layout.tsx` rather than `next/font`, so the
build works without network access to Google. If you would rather self-host
them, switch to `next/font/google`.

## Credits

Map data © OpenStreetMap contributors. Basemap © CARTO.
