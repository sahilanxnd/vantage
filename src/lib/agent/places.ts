import { distanceMiles, round, MILES_TO_M } from "./geo";
import { listPlaces } from "../queries";

/**
 * Place search over OpenStreetMap via the Overpass API — free, worldwide,
 * no API key. The curated rows in our own database are merged in and marked
 * `curated: true`, because a hand-written note beats a raw OSM node.
 */
const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";

/** What the model is allowed to ask for, mapped to real OSM tags. */
export const KINDS: Record<string, string[]> = {
  bar: ['["amenity"="bar"]', '["amenity"="pub"]'],
  nightclub: ['["amenity"="nightclub"]'],
  cafe: ['["amenity"="cafe"]'],
  restaurant: ['["amenity"="restaurant"]'],
  liquor_store: ['["shop"="alcohol"]', '["shop"="wine"]'],
  convenience: ['["shop"="convenience"]'],
  viewpoint: ['["tourism"="viewpoint"]'],
  park: ['["leisure"="park"]'],
  beach: ['["natural"="beach"]'],
  firepit: ['["leisure"="firepit"]', '["leisure"="bbq"]'],
  library: ['["amenity"="library"]'],
  museum: ['["tourism"="museum"]'],
  university: ['["amenity"="university"]', '["amenity"="college"]'],
  transit_stop: ['["public_transport"="station"]', '["railway"="station"]'],
};

export type FoundPlace = {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  distanceMiles: number;
  openingHours?: string;
  website?: string;
  curated?: boolean;
  note?: string;
  osmTags?: Record<string, string>;
};

function buildQuery(kinds: string[], lat: number, lng: number, radiusM: number) {
  const filters = kinds.flatMap((k) => KINDS[k] ?? []);

  const body = filters
    .map((f) => `node${f}(around:${radiusM},${lat},${lng});way${f}(around:${radiusM},${lat},${lng});`)
    .join("");

  return `[out:json][timeout:25];(${body});out center ${80};`;
}

export async function searchPlaces(opts: {
  lat: number;
  lng: number;
  radiusMiles: number;
  kinds: string[];
  nameContains?: string;
  limit?: number;
}): Promise<{ places: FoundPlace[]; source: string; warning?: string }> {
  // Validate before anything else. This used to happen inside the try block
  // around the Overpass call, so a typo'd category came back as "0 results"
  // instead of "that category does not exist" — and the model had no way to
  // learn it had asked for the wrong thing.
  const unknown = opts.kinds.filter((k) => !KINDS[k]);
  if (unknown.length) {
    throw new Error(
      `Unknown kind(s): ${unknown.join(", ")}. Valid kinds are: ${Object.keys(KINDS).join(", ")}`
    );
  }
  if (!opts.kinds.length) throw new Error("Pass at least one kind to search for.");

  const radiusM = Math.min(opts.radiusMiles, 50) * MILES_TO_M;
  const limit = Math.min(opts.limit ?? 25, 60);
  const origin = { lat: opts.lat, lng: opts.lng };

  // Curated rows first — these carry the hand-written notes.
  const curated: FoundPlace[] = (await listPlaces())
    .filter((p) => opts.kinds.includes(p.kind))
    .map((p) => ({
      id: `curated:${p.slug}`,
      name: p.name,
      kind: p.kind,
      lat: p.lat,
      lng: p.lng,
      distanceMiles: round(distanceMiles(origin, p)),
      curated: true,
      note: p.note || undefined,
    }))
    .filter((p) => p.distanceMiles <= opts.radiusMiles);

  let osm: FoundPlace[] = [];
  let warning: string | undefined;

  try {
    const res = await fetch(OVERPASS, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "data=" + encodeURIComponent(buildQuery(opts.kinds, opts.lat, opts.lng, radiusM)),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`Overpass returned ${res.status}`);
    const data = await res.json();

    osm = (data.elements ?? [])
      .map((el: any) => {
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (lat == null || lng == null) return null;
        const tags = el.tags ?? {};
        if (!tags.name) return null; // unnamed nodes are noise
        return {
          id: `osm:${el.type}/${el.id}`,
          name: tags.name,
          kind: opts.kinds[0],
          lat,
          lng,
          distanceMiles: round(distanceMiles(origin, { lat, lng })),
          openingHours: tags.opening_hours,
          website: tags.website,
          osmTags: {
            ...(tags.amenity && { amenity: tags.amenity }),
            ...(tags.shop && { shop: tags.shop }),
            ...(tags.cuisine && { cuisine: tags.cuisine }),
            ...(tags.outdoor_seating && { outdoor_seating: tags.outdoor_seating }),
            ...(tags["addr:street"] && { street: tags["addr:street"] }),
          },
        } as FoundPlace;
      })
      .filter(Boolean) as FoundPlace[];
  } catch (e) {
    warning =
      "OpenStreetMap search failed, so only the curated places were searched. " +
      (e instanceof Error ? e.message : "");
  }

  const seen = new Set<string>();
  const all = [...curated, ...osm].filter((p) => {
    const key = p.name.toLowerCase() + Math.round(p.lat * 1000) + Math.round(p.lng * 1000);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const filtered = opts.nameContains
    ? all.filter((p) => p.name.toLowerCase().includes(opts.nameContains!.toLowerCase()))
    : all;

  filtered.sort((a, b) => a.distanceMiles - b.distanceMiles);

  return {
    places: filtered.slice(0, limit),
    source: osm.length ? "OpenStreetMap + curated" : "curated only",
    warning,
  };
}
