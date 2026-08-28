import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./schema";

/**
 * PGlite — real Postgres compiled to WebAssembly. No native module to
 * build, no database server to install, and the SQL is genuine Postgres,
 * so moving to a hosted database later is a connection string change:
 *
 *   npm i postgres
 *   import { drizzle } from "drizzle-orm/postgres-js";
 *   const database = drizzle(postgres(process.env.DATABASE_URL!), { schema });
 *
 * Nothing in queries.ts or any page changes.
 */
const DIR = process.env.DATABASE_DIR ?? "./vantage-db";

const DDL = `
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
`;

type Db = ReturnType<typeof drizzle<typeof schema>>;

// Cached on globalThis so `next dev` hot reloads reuse one instance, and
// created lazily so importing this file never starts a database — which
// would otherwise fire during the production build.
const g = globalThis as unknown as { __vantageDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__vantageDb) {
    g.__vantageDb = (async () => {
      const client = new PGlite(DIR);
      await client.waitReady;
      await client.exec(DDL);
      return drizzle(client, { schema });
    })();
  }
  return g.__vantageDb;
}

export { schema };
