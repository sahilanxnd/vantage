import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { places, savedPlaces, users } from "./schema";

const newId = () => crypto.randomUUID();
const now = () => Date.now();

/* ---------------------------------------------------------------- users */

export async function findUserByEmail(email: string) {
  const db = await getDb();
  const rows = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return rows[0] ?? null;
}

export async function findUserById(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name, prefs: users.prefs })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0] ?? null;
}

export async function createUser(email: string, passwordHash: string, name: string | null) {
  const db = await getDb();
  const row = { id: newId(), email: email.toLowerCase(), passwordHash, name, prefs: "{}", createdAt: now() };
  await db.insert(users).values(row);
  return row;
}

export async function setPrefs(userId: string, prefs: unknown) {
  const db = await getDb();
  await db.update(users).set({ prefs: JSON.stringify(prefs) }).where(eq(users.id, userId));
}


export async function findUserProfile(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: users.id, email: users.email, name: users.name,
      prefs: users.prefs, createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0] ?? null;
}

/* --------------------------------------------------------------- places */

export async function listPlaces() {
  const db = await getDb();
  return db.select().from(places).orderBy(asc(places.name));
}

export async function listPlacesByElevation() {
  const db = await getDb();
  return db.select().from(places).orderBy(desc(places.elevation));
}

export async function findPlaceBySlug(slug: string) {
  const db = await getDb();
  const rows = await db.select().from(places).where(eq(places.slug, slug)).limit(1);
  return rows[0] ?? null;
}

/* ---------------------------------------------------------------- saved */

export async function listSaved(userId: string) {
  const db = await getDb();
  return db
    .select({ saved: savedPlaces, place: places })
    .from(savedPlaces)
    .innerJoin(places, eq(savedPlaces.placeId, places.id))
    .where(eq(savedPlaces.userId, userId))
    .orderBy(desc(savedPlaces.createdAt));
}

export async function findSaved(userId: string, placeId: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(savedPlaces)
    .where(and(eq(savedPlaces.userId, userId), eq(savedPlaces.placeId, placeId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertSaved(userId: string, placeId: string, status: string) {
  const db = await getDb();
  const existing = await findSaved(userId, placeId);
  if (existing) {
    await db.update(savedPlaces).set({ status }).where(eq(savedPlaces.id, existing.id));
  } else {
    await db.insert(savedPlaces).values({ id: newId(), userId, placeId, status, note: null, createdAt: now() });
  }
  return status;
}

export async function removeSaved(userId: string, placeId: string) {
  const db = await getDb();
  await db
    .delete(savedPlaces)
    .where(and(eq(savedPlaces.userId, userId), eq(savedPlaces.placeId, placeId)));
}
