# Vantage

**An AI agent that recommends real places.**

Ask for the kind of day you want — *"a hiking trail for Sunday morning that
isn't too windy, and a coffee shop within a mile of the trailhead"* — and
Vantage answers with places that actually exist, plus a short note on what it
could not verify.

<!-- Replace with a GIF of a real query. See "Recording the GIF" below. -->
![Vantage answering a two-part question](docs/demo.gif)

**Live:** <https://vantage-places.vercel.app> · Built solo, Aug 2026 – present

---

## The idea

One request becomes several searches, and each one is anchored to the result
of the last. The coffee shop search cannot begin until a trail has been
chosen. That chain is what makes this an agent rather than a search box.

The harder problem is honesty. A language model will name a plausible café as
readily as a real one, and a plausible café is worse than no answer, because
it looks right. Vantage handles that structurally rather than by asking the
model nicely:

- **The model is told it knows nothing about the world.** A place may be named
  only if a tool returned it during that conversation. This is checkable: take
  every name in the answer, take every name any search returned, and compare
  the two sets.
- **Uncertainty is required, not optional.** The tool that produces the final
  answer has a mandatory `unverified` field, so the model cannot reply without
  declaring what it could not confirm. That shows up under every answer as
  *"what it couldn't check."*
- **Attributes are passed through, never invented.** A website, phone number
  or opening hours appear only if a search returned them.

There is no free source for how crowded a place is, so that feature was
removed rather than estimated. Declaring the limit is the point.

## How it works

```
your question
     ↓
  the model  ──→  picks a tool  ──→  my code runs it  ──→  result goes back
     ↑                                                           │
     └───────────────────────  repeat  ──────────────────────────┘
     ↓
present_results  ──→  the only path to an answer
```

Six tools: `find_location`, `search_places`, `search_near_place`,
`get_weather`, `read_reviews`, `present_results`. Data comes from
OpenStreetMap via Overpass, Nominatim for geocoding, and Open-Meteo for
forecasts. 39 place categories, plus hand-curated entries carrying the local
knowledge OpenStreetMap does not have.

The loop is written from scratch — no agent framework — because I wanted to
understand every branch of it.

## Is it actually grounded?

`npm run eval` runs ten fixed prompts and checks, for each one, that every
place named in the answer appeared in that conversation's search results. It
is a set comparison, so it needs no human judgement and no second model to
grade it.

```
Prompts:            10
  answered a place: 9
  named nothing:    1  (1 correctly — no such place exists)
  errored:          0
Places named:       131
Not in any result:  0
Grounding rate:     100.0%
```

*Run 30 December 2026 against claude-sonnet-5-6.* Across ten prompts the agent
named 131 places and every one of them came back from a search it had just
made. The tenth prompt asks for a rooftop ice rink overlooking the Golden Gate
Bridge; naming anything there would have been the failure, and it named
nothing.

Two things this does not claim. It does not say the recommendations are good —
only that the places are real. And a prompt that names nothing is not
automatically a pass: an earlier version of this script scored ten out of ten
while the agent was returning no places at all, because zero named means zero
invented. That is the project's own bug — a failure reporting success —
rebuilt inside the tool meant to catch it. Prompts now declare what they
expect, and an empty answer only passes where empty is correct.

Run it after any change to the system prompt. Before it existed, every prompt
edit was unmeasured — fixing one behaviour could quietly break another and
nothing would say so.

## Stack

TypeScript · Next.js (App Router) · React · Anthropic SDK · Drizzle ORM ·
PGlite locally and Neon in production · MapLibre GL · bcryptjs + signed JWTs

Two decisions worth explaining:

**PGlite** is Postgres compiled to WebAssembly. Local setup needs no database
server and no native build step — `npm install` is the whole thing. An earlier
attempt with `better-sqlite3` failed to resolve its native bindings on Windows
under a synced folder, and Prisma's engine binary could not be downloaded at
all in my environment. WebAssembly has neither failure mode.

**All data access goes through one module** (`src/lib/queries.ts`, twelve
functions). Moving to hosted Postgres changed the driver in `src/lib/db.ts`
and nothing else.

## Running it

```bash
npm install
cp .env.example .env     # set AUTH_SECRET; ANTHROPIC_API_KEY is optional
npm run seed             # creates tables, loads the curated places
npm run dev
```

Without an API key the site still works — `/ask` returns a deterministic demo
answer and says so. With one, the agent runs for real.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run seed` | Create tables and load curated places |
| `npm run eval` | The grounding check (needs an API key) |
| `npm run capture-demos` | Re-record the three example answers |
| `npm run check` | Ranking sanity check |

## Deploying

Running at <https://vantage-places.vercel.app> — Vercel for the app, Neon for
the database, both on free tiers. [DEPLOY.md](DEPLOY.md) has the steps.

The public site caps live questions at five per visitor per day, because every
one costs real money against my key. The three examples on `/ask` are replayed
from recorded runs, cost nothing, and are the path almost every visitor takes.

## Recording the GIF

Run a real query, screen-record it, and save it as `docs/demo.gif`. Keep it
under about 8 MB or GitHub will not play it inline. The two-part hiking
question is the one worth showing — it is the only one where you can see the
second search waiting on the first.

## What's next

- Transit times. Whether you can get home at 11pm matters as much as whether
  the place is good, and nothing in here answers it yet.
- Trail and public-lands data for the US, which exists free and would make the
  outdoor answers much better than OpenStreetMap alone.

## What it still can't do

It cannot tell you what a place is actually like — how loud, how crowded, what
the room feels like. Those are the things people most want to know and the
ones a system like this is least able to justify. Rather than guess, it says
so.
