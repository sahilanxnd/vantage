import { getDb, DDL, isHosted } from "../src/lib/db";
import { places } from "../src/lib/schema";
import { PLACES } from "../src/data/places";
import { eq } from "drizzle-orm";

/**
 * Creates the tables if they are missing, then loads the curated places.
 *
 * Locally this is mostly a no-op for the schema, because PGlite runs the DDL
 * every time it opens. Against hosted Postgres nothing has created the tables
 * yet, so the first run here is what builds them. Safe to run repeatedly —
 * every statement is CREATE IF NOT EXISTS, and places are matched by slug.
 */
async function main() {
  if (isHosted) {
    const { neon } = await import("@neondatabase/serverless");

    // `.query(text)` is how the HTTP driver takes SQL that is not a tagged
    // template, which is what we need for DDL read from a string. It exists at
    // runtime but is missing from NeonQueryFunction's published type, so the
    // shape is declared here rather than sprinkling `any` through the loop.
    const sql = neon(process.env.DATABASE_URL!) as unknown as {
      query: (text: string, params?: unknown[]) => Promise<unknown>;
    };

    // The HTTP driver sends one statement per call, so split the script.
    for (const statement of DDL.split(";").map((x) => x.trim()).filter(Boolean)) {
      await sql.query(statement);
    }
    console.log("Schema ready on hosted Postgres.");
  }

  const db = await getDb();

  let created = 0;
  let updated = 0;

  for (const p of PLACES) {
    const found = await db.select({ id: places.id }).from(places).where(eq(places.slug, p.slug)).limit(1);
    if (found[0]) {
      await db.update(places).set(p).where(eq(places.slug, p.slug));
      updated++;
    } else {
      await db.insert(places).values({ id: crypto.randomUUID(), ...p });
      created++;
    }
  }

  console.log(`Places seeded — ${created} created, ${updated} updated.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
