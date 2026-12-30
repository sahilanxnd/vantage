import { distanceMiles, round, MILES_TO_M } from "./geo";
import { listPlaces } from "../queries";

/**
 * Place search over OpenStreetMap via the Overpass API — free, worldwide,
 * no API key. The curated rows in our own database are merged in and marked
 * `curated: true`, because a hand-written note beats a raw OSM node.
 */
const OVERPASS_ENDPOINTS = (
  process.env.OVERPASS_URL ??
  [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    // overpass.osm.ch is deliberately absent: it answers 200 OK with zero
    // elements for every query, which is worse than being down. A mirror that
    // fails loudly can be routed around; one that returns a confident empty
    // result cannot be distinguished from an empty city.
  ].join(",")
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/**
 * Overpass is a free, shared, volunteer-run service. It fails in several
 * different ways and only some of them look like failures, so this wrapper
 * exists to turn all of them into thrown errors with a readable message:
 *
 *  - an HTTP error (429 rate limit, 504 gateway timeout, 406 rejection)
 *  - HTTP 200 with a `remark` field, which is how it reports a query that
 *    ran out of time — the sneaky one, because `elements` is just empty
 *  - a network error or our own abort
 *
 * It also sends an Accept header and an identifying User-Agent. Overpass
 * asks clients to identify themselves, and a missing Accept header is one
 * documented cause of a 406 from the Apache in front of it.
 */
async function overpassFetch(query: string): Promise<any> {
  const problems: string[] = [];
  const empties: string[] = [];
  let lastEmpty: any = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": "vantage/0.1 (student project; https://github.com/)",
        },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(45000),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status} ${res.statusText}${body ? " — " + body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) : ""}`);
      }

      const data = await res.json();

      // 200 OK with a remark means the query was accepted and then gave up.
      if (data.remark) throw new Error(String(data.remark).slice(0, 160));

      // An empty response is ambiguous: the area really may have none of what
      // was asked for, or this mirror may be serving an empty dataset. Keep it
      // as a candidate, but try the next mirror before believing it.
      if (!data.elements?.length) {
        empties.push(new URL(endpoint).host);
        lastEmpty = data;
        continue;
      }

      return data;
    } catch (e) {
      const host = new URL(endpoint).host;
      problems.push(`${host}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Every mirror that answered said "nothing here". Two or more agreeing is
  // good enough to believe; a single one is not, but it is all we have.
  if (lastEmpty) return lastEmpty;

  throw new Error(problems.join(" | "));
}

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

  // Things to actually do. OSM tags these well, and without them here the
  // model simply cannot look for them — the enum is the whole world it can ask
  // about, so anything missing is invisible rather than merely unsupported.
  theme_park: ['["tourism"="theme_park"]', '["attraction"="amusement_ride"]'],
  go_karting: ['["sport"="karting"]', '["leisure"="track"]["sport"="motor"]'],
  bowling: ['["leisure"="bowling_alley"]'],
  arcade: ['["leisure"="amusement_arcade"]'],
  cinema: ['["amenity"="cinema"]'],
  theatre: ['["amenity"="theatre"]'],
  music_venue: ['["amenity"="music_venue"]', '["amenity"="nightclub"]["music"~"."]'],
  gallery: ['["tourism"="gallery"]', '["tourism"="artwork"]'],
  zoo: ['["tourism"="zoo"]'],
  aquarium: ['["tourism"="aquarium"]'],
  climbing: ['["leisure"="climbing"]', '["sport"="climbing"]'],
  swimming: ['["leisure"="swimming_pool"]', '["leisure"="water_park"]'],
  minigolf: ['["leisure"="miniature_golf"]'],
  garden: ['["leisure"="garden"]', '["leisure"="botanical_garden"]'],
  stadium: ['["leisure"="stadium"]'],
  bakery: ['["shop"="bakery"]', '["amenity"="ice_cream"]'],
  market: ['["amenity"="marketplace"]', '["shop"="greengrocer"]'],
  mall: ['["shop"="mall"]', '["shop"="department_store"]'],
  hotel: ['["tourism"="hotel"]', '["tourism"="hostel"]'],
  spa: ['["leisure"="spa"]', '["amenity"="public_bath"]'],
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
  phone?: string;
  curated?: boolean;
  note?: string;
  osmTags?: Record<string, string>;
};

function buildQuery(kinds: string[], lat: number, lng: number, radiusM: number) {
  const filters = kinds.flatMap((k) => KINDS[k] ?? []);

  // `nwr` matches nodes, ways and relations in one statement. The previous
  // version emitted a separate node and way line per tag, so a two-tag search
  // was four statements over the same area — twice the work for the server,
  // which is what pushes a large radius over its time limit.
  const body = filters.map((f) => `nwr${f}(around:${radiusM},${lat},${lng});`).join("");

  return `[out:json][timeout:60];(${body});out center 80;`;
}

/**
 * A second, independent provider. Overpass and Nominatim are both OpenStreetMap
 * but they are different services on different infrastructure with different
 * failure modes — so "Overpass is down" stops meaning "the app has no places".
 *
 * The tradeoff is honest: Nominatim is a text search, not a tag query, so the
 * results are looser. A search for bars can return a street with "bar" in its
 * name. It is a fallback, not a replacement, and callers say so in the warning.
 */
const NOMINATIM = "https://nominatim.openstreetmap.org/search";

/** Rough plain-language terms for each kind, since Nominatim matches on text. */
const KIND_TERMS: Record<string, string> = {
  bar: "bar", nightclub: "nightclub", cafe: "cafe", restaurant: "restaurant",
  liquor_store: "liquor store", convenience: "convenience store",
  viewpoint: "viewpoint", park: "park", beach: "beach", firepit: "fire pit",
  library: "library", museum: "museum", university: "university",
  transit_stop: "station",
};

async function nominatimSearch(
  kind: string, lat: number, lng: number, radiusMiles: number, limit: number
): Promise<FoundPlace[]> {
  // A degree of latitude is ~69 miles; longitude shrinks with latitude.
  const dLat = radiusMiles / 69;
  const dLng = radiusMiles / (69 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));

  const url =
    `${NOMINATIM}?format=jsonv2&limit=${Math.min(limit, 40)}&bounded=1` +
    `&viewbox=${lng - dLng},${lat + dLat},${lng + dLng},${lat - dLat}` +
    `&q=${encodeURIComponent(KIND_TERMS[kind] ?? kind)}`;

  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "vantage/0.1 (student project)" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);

  const rows = await res.json();
  return (Array.isArray(rows) ? rows : [])
    .map((r: any) => {
      const rlat = parseFloat(r.lat), rlng = parseFloat(r.lon);
      if (!isFinite(rlat) || !isFinite(rlng)) return null;
      const name = r.name || String(r.display_name ?? "").split(",")[0];
      if (!name) return null;
      return {
        id: `nominatim:${r.osm_type}/${r.osm_id}`,
        name,
        kind,
        lat: rlat,
        lng: rlng,
        distanceMiles: round(distanceMiles({ lat, lng }, { lat: rlat, lng: rlng })),
        osmTags: { source: "nominatim", ...(r.type && { type: r.type }) },
      } as FoundPlace;
    })
    .filter(Boolean) as FoundPlace[];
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

  let osm: FoundPlace[] = [];
  let warning: string | undefined;

  // Curated rows first — these carry the hand-written notes.
  //
  // Wrapped, because this is the optional half of the search and it used to be
  // able to kill the other half. When the local database could not open, this
  // threw, searchPlaces died here, and the agent reported that the entire place
  // search had failed — while OpenStreetMap, the actual source of almost every
  // result, was reachable the whole time. Eighteen hand-written rows being
  // unavailable is a footnote; it is not a reason to return nothing.
  //
  // Same shape as the validation bug: a step that cannot do much good was
  // placed where it could do all the harm.
  let curated: FoundPlace[] = [];
  let curatedWarning: string | undefined;
  try {
    curated = (await listPlaces())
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
  } catch (e) {
    // Say so rather than quietly returning fewer results. A smaller answer
    // that looks complete is the failure this project keeps running into.
    curatedWarning =
      "The curated places could not be read (" +
      (e instanceof Error ? e.message : String(e)) +
      "), so this search covers OpenStreetMap only.";
  }

  // One attempt at the radius asked for; if every mirror refuses, one more at
  // a smaller radius before giving up. A wide search over a dense city is the
  // most likely thing to be rejected, and half a result set beats none.
  let data: any = null;
  let narrowedTo: number | null = null;

  try {
    data = await overpassFetch(buildQuery(opts.kinds, opts.lat, opts.lng, radiusM));
  } catch (first) {
    const firstMsg = first instanceof Error ? first.message : String(first);
    const smaller = Math.round(radiusM / 3);

    if (radiusM > 12000) {
      try {
        data = await overpassFetch(buildQuery(opts.kinds, opts.lat, opts.lng, smaller));
        narrowedTo = smaller;
      } catch (second) {
        warning =
          "Place search failed — OpenStreetMap could not be reached, so only the " +
          "curated places were searched. " + firstMsg;
      }
    } else {
      warning =
        "Place search failed — OpenStreetMap could not be reached, so only the " +
        "curated places were searched. " + firstMsg;
    }
  }

  // Overpass gave us nothing. Before reporting failure, try the other service.
  if (!data) {
    const overpassProblem = warning ?? "";
    const viaNominatim: FoundPlace[] = [];
    const nomProblems: string[] = [];

    for (const kind of opts.kinds) {
      try {
        viaNominatim.push(...(await nominatimSearch(kind, opts.lat, opts.lng, opts.radiusMiles, limit)));
      } catch (e) {
        nomProblems.push(e instanceof Error ? e.message : String(e));
      }
    }

    if (viaNominatim.length) {
      osm = viaNominatim.filter((p) => p.distanceMiles <= opts.radiusMiles);
      warning =
        "OpenStreetMap's tag search was unavailable, so these came from its text " +
        "search instead — the matching is looser and some results may not be the " +
        "kind of place asked for. Check before relying on any of them. (" +
        overpassProblem.slice(0, 160) + ")";
    } else if (nomProblems.length) {
      warning = (overpassProblem + " Fallback search also failed: " + nomProblems.join("; ")).trim();
    }
  }

  if (narrowedTo) {
    warning =
      `The full ${opts.radiusMiles}-mile search was refused by OpenStreetMap, so this ` +
      `covers about ${Math.round(narrowedTo / MILES_TO_M)} miles instead. There may be ` +
      `closer-matching places further out that are not listed here.`;
  }

  try {
    osm = (data?.elements ?? [])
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
          // OSM stores contact details under two competing conventions.
          website: tags.website ?? tags["contact:website"] ?? tags.url,
          phone: tags.phone ?? tags["contact:phone"],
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
      "OpenStreetMap returned data this app could not read. " +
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
    warning: [curatedWarning, warning].filter(Boolean).join(" ") || undefined,
  };
}
