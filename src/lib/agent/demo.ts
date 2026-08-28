import { PLACES, type SeedPlace } from "@/data/places";
import type { AgentResult } from "./run";

/**
 * Demo mode — used when ANTHROPIC_API_KEY is not set.
 *
 * Instead of failing, /ask still works: it picks three real places from the
 * hand-curated list, matched to a few keywords in the request and sorted by
 * distance. It is deterministic and needs no network, so the page is fully
 * demoable while developing. It is HONEST about being a stand-in — no live
 * weather, no crowd inference, no OpenStreetMap search — the way a real result
 * declares what it could not check.
 */

function miles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 3958.8;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Map words in the request onto a predicate over the curated fields. */
function intentFilter(message: string): { label: string; match: (p: SeedPlace) => boolean } | null {
  const m = message.toLowerCase();
  const has = (...words: string[]) => words.some((w) => m.includes(w));
  const tag = (p: SeedPlace, t: string) => p.tags.split(",").includes(t);

  if (has("sunset", "golden hour", "golden-hour")) return { label: "sunset", match: (p) => tag(p, "sunset") || p.kind === "viewpoint" };
  if (has("quiet", "read", "study", "calm", "peace")) return { label: "quiet", match: (p) => tag(p, "quiet") };
  if (has("beach", "sand", "surf")) return { label: "beach", match: (p) => p.kind === "beach" };
  if (has("water", "waterfront", "bay", "ocean")) return { label: "on the water", match: (p) => p.kind === "beach" || p.kind === "waterfront" };
  if (has("date", "romantic", "girlfriend", "boyfriend", "partner")) return { label: "a date", match: (p) => tag(p, "date") };
  if (has("dog", "pup")) return { label: "dogs", match: (p) => tag(p, "dogs") };
  if (has("park", "picnic", "grass", "green")) return { label: "a park", match: (p) => p.kind === "park" };
  if (has("view", "skyline", "photo", "photograph", "vista")) return { label: "the view", match: (p) => p.kind === "viewpoint" || tag(p, "sunset") };
  if (has("free", "broke", "cheap", "budget")) return { label: "free", match: (p) => p.costTier === "free" };
  return null;
}

export function demoResult(opts: {
  message: string;
  lat: number;
  lng: number;
  placeLabel?: string;
}): AgentResult {
  const label = opts.placeLabel ?? "your location";
  const intent = intentFilter(opts.message);

  const ranked = PLACES.map((p) => ({ p, dist: miles(opts.lat, opts.lng, p.lat, p.lng) })).sort(
    (a, b) => a.dist - b.dist
  );

  // Prefer places matching the intent; fall back to nearest overall so we
  // always return three.
  const matched = intent ? ranked.filter(({ p }) => intent.match(p)) : [];
  const chosen = (matched.length >= 3 ? matched : ranked).slice(0, 3);

  const picks = chosen.map(({ p, dist }) => {
    const shortBlurb = p.blurb.split(". ")[0].replace(/\.$/, "");
    const why = intent && intent.match(p)
      ? `Fits "${intent.label}" — ${shortBlurb}.`
      : `${shortBlurb}.`;
    return {
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      kind: p.kind,
      distance_miles: Math.round(dist * 10) / 10,
      why,
    };
  });

  const answer =
    `Demo mode — no API key set, so I'm choosing from Vantage's hand-curated ` +
    `San Francisco list rather than searching live. Here are three near ${label}` +
    (intent ? `, leaning toward ${intent.label}` : "") +
    `, nearest first. Add an Anthropic key to unlock live weather, crowd inference and full map search.`;

  const steps = [
    {
      tool: "search_places",
      input: { kinds: [intent?.label ?? "any"], radius_miles: Math.ceil(chosen.at(-1)?.dist ?? 5) },
      ok: true,
      summary: `${chosen.length} curated places near ${label}${intent ? ` matching "${intent.label}"` : ""}`,
    },
  ];

  const unverified = [
    "Demo mode: these come from a fixed curated list, not a live search — add ANTHROPIC_API_KEY in .env to run the real agent.",
    "No live weather or crowd data in demo mode — the real agent checks the forecast and infers how busy a place is likely to be.",
  ];

  const excluded =
    intent && matched.length > 3
      ? [`${matched.length - 3} more "${intent.label}" places were further out.`]
      : [];

  return { answer, picks, unverified, excluded, steps };
}
