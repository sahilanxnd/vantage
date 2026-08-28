import { getDb } from "../src/lib/db";
import { places } from "../src/lib/schema";
import { PLACES } from "../src/data/places";
import { eq } from "drizzle-orm";

async function main() {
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
