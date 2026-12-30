import type { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import * as schema from "./schema";

/**
 * Two drivers, one database.
 *
 * Locally: PGlite — real Postgres compiled to WebAssembly. No native module
 * to build, no server to install.
 *
 * In production: Neon over HTTP. PGlite cannot work on a serverless host —
 * every request gets a fresh, empty container, so anything written would be
 * discarded the moment the request ended. A signed-up user would vanish.
 *
 * The SQL is genuine Postgres either way, so nothing in queries.ts or in any
 * page changes. Which driver runs is decided by one environment variable.
 */
const DATABASE_URL = process.env.DATABASE_URL;
const DIR = process.env.DATABASE_DIR ?? "./vantage-db";

export const DDL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT,
    prefs TEXT NOT NULL DEFAULT '{}',
    created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS places (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    country TEXT NOT NULL,
    kind TEXT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    elevation INTEGER NOT NULL DEFAULT 0,
    bearing_min INTEGER NOT NULL DEFAULT 0,
    bearing_max INTEGER NOT NULL DEFAULT 360,
    cost_tier TEXT NOT NULL DEFAULT 'free',
    indoor BOOLEAN NOT NULL DEFAULT FALSE,
    lit BOOLEAN NOT NULL DEFAULT FALSE,
    tags TEXT NOT NULL DEFAULT '',
    blurb TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS saved_places (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'to_try',
    note TEXT,
    created_at BIGINT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS saved_user_place ON saved_places (user_id, place_id);

  -- One row per visitor per day. The visitor is a salted hash of their IP,
  -- never the address itself: enough to count against, useless for anything
  -- else, and nothing to leak.
  CREATE TABLE IF NOT EXISTS rate_limits (
    id TEXT PRIMARY KEY,
    visitor TEXT NOT NULL,
    day TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL
  );
`;

type Db = ReturnType<typeof drizzlePglite<typeof schema>>;

// Cached on globalThis so `next dev` hot reloads reuse one instance, and
// created lazily so importing this file never starts a database — which
// would otherwise fire during the production build.
const g = globalThis as unknown as { __vantageDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__vantageDb) {
    g.__vantageDb = DATABASE_URL ? neonDb() : pgliteDb();
  }
  return g.__vantageDb;
}

async function pgliteDb(): Promise<Db> {
  // Loaded here rather than at the top of the file so production never pulls
  // it in at all. PGlite ships a WebAssembly build that resolves its own
  // asset paths at runtime; on a serverless host it is both unusable and
  // unnecessary, and a module that only breaks at import time is a bad thing
  // to carry into a deploy for no reason.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const client = new PGlite(DIR);
  await client.waitReady;
  await client.exec(DDL);
  return drizzle(client, { schema });
}

async function neonDb(): Promise<Db> {
  // Imported here rather than at the top so a local run never loads the
  // driver, and so the package is only required when DATABASE_URL is set.
  const { neon } = await import("@neondatabase/serverless");
  const { drizzle: drizzleNeon } = await import("drizzle-orm/neon-http");
  const sql = neon(DATABASE_URL!);

  // The cast is the one piece of untidiness. Both are Drizzle over real
  // Postgres and every query in queries.ts runs identically on each, but
  // their driver-specific result types differ, so TypeScript will not see
  // them as the same type on its own. Casting once here keeps every call
  // site clean rather than spreading a union through the whole app.
  return drizzleNeon(sql, { schema }) as unknown as Db;
}

/** True when running against hosted Postgres rather than the local file. */
export const isHosted = Boolean(DATABASE_URL);

export { schema };
