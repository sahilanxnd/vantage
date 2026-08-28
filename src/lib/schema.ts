import { pgTable, text, integer, doublePrecision, boolean, bigint, uniqueIndex } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  /** JSON blob of onboarding answers, kept as text so it travels
   *  between databases without a schema change. */
  prefs: text("prefs").notNull().default("{}"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const places = pgTable("places", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  country: text("country").notNull(),
  kind: text("kind").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  elevation: integer("elevation").notNull().default(0),
  /** Compass range with an unobstructed view, in degrees. */
  bearingMin: integer("bearing_min").notNull().default(0),
  bearingMax: integer("bearing_max").notNull().default(360),
  costTier: text("cost_tier").notNull().default("free"),
  indoor: boolean("indoor").notNull().default(false),
  lit: boolean("lit").notNull().default(false),
  /** Comma-separated: sunset,quiet,parking,date,group,firepit */
  tags: text("tags").notNull().default(""),
  blurb: text("blurb").notNull().default(""),
  note: text("note").notNull().default(""),
});

export const savedPlaces = pgTable(
  "saved_places",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    placeId: text("place_id").notNull().references(() => places.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("to_try"), // to_try | been | not_for_me
    note: text("note"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => ({ userPlace: uniqueIndex("saved_user_place").on(t.userId, t.placeId) })
);

export type Place = typeof places.$inferSelect;
export type User = typeof users.$inferSelect;
export type SavedPlace = typeof savedPlaces.$inferSelect;
