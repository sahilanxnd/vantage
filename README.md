# Vantage

An AI agent that recommends real places — say what kind of day you want, and it
searches live map and weather data to answer with places that actually exist.

**Live:** https://vantage-places.vercel.app

![The ask page: the steps it took, the answer, and the places pinned on the map](docs/screenshot-ask.png)

## What it does

- Takes a plain-language request: *"a hiking trail for Sunday morning that isn't too windy, and a coffee shop within a mile of the trailhead"*
- Breaks it into several searches, each one anchored to the result of the last
- Checks the hourly forecast for that place on that day, not just today's weather
- Works anywhere in the world and for any date, not only here and now
- Shows every step it took — which tools it called and how many results came back
- Ends every answer with what it could not verify

![Every answer ends with what it could not confirm](docs/screenshot-unverified.png)

## How it fits together

```
your question
     ↓
  the model  ──→  picks a tool  ──→  the app runs it  ──→  result goes back
     ↑                                                           │
     └───────────────────────  repeat  ──────────────────────────┘
     ↓
present_results  ──→  the only path to an answer
```

Six tools: `find_location`, `search_places`, `search_near_place`, `get_weather`,
`read_reviews`, `present_results`. The loop is written from scratch rather than
with an agent framework, so every branch of it is visible.

## Does it make things up?

`npm run eval` runs ten fixed prompts and checks that every place named in each
answer appeared in that conversation's search results. It is a set comparison,
so it needs no human judgement and no second model to grade it.

```
Prompts:            10
  answered a place: 9
  named nothing:    1  (1 correctly — no such place exists)
  errored:          0
Places named:       131
Not in any result:  0
Grounding rate:     100.0%
```

This does not claim the recommendations are good — only that the places are real.

## Stack

| | |
|---|---|
| `Next.js` | App Router, server components, API routes |
| `TypeScript` | strict, no implicit any |
| `Anthropic API` | the model behind the agent loop |
| `Drizzle ORM` | all data access through one 12-function module |
| `PGlite` | Postgres in WebAssembly for local work — no database server to install |
| `Neon` | hosted Postgres in production, since serverless hosts discard local files |
| `MapLibre GL` | 3D map, camera fly-to, no API key |
| `OpenStreetMap` | places, via Overpass; Nominatim for geocoding |
| `Open-Meteo` | hourly forecasts, no API key |
| `bcryptjs` + `jose` | auth written from scratch, signed JWTs in httpOnly cookies |
