import type { Place } from "./schema";
import type { WeatherWindow } from "./agent/weather";
import { sunTimes } from "./sun";

/**
 * The ranker. Given the curated places and the conditions right now, it scores
 * every place and returns the three that fit best — with a reason each, and an
 * honest note about what got hidden and why. This is the product: the bit that
 * decides *where to go right now* instead of showing a list.
 *
 * It is a pure function (no fetching, no clock, no database) so it can be unit
 * tested by handing it a fixed `now`, weather, and prefs.
 */

export type RankContext = {
  now: Date;
  origin: { lat: number; lng: number };
  weather?: WeatherWindow; // may be missing if the forecast lookup failed
  prefs?: Record<string, string[]>;
};

export type RankedPlace = {
  place: Place;
  score: number;
  reason: string; // the one line to show under the pick
  reasons: string[];
};

export type RankResult = {
  picks: RankedPlace[];
  ranked: RankedPlace[]; // everything, best first
  hiddenCount: number;
  hiddenNote: string; // "4 more hidden — too windy for the exposed spots"
  /**
   * Preferences that nothing in the curated set can satisfy. Saying so is the
   * point: a ranker that silently returns the same parks when someone asks for
   * nightlife looks broken, and is indistinguishable from one that ignored them.
   */
  unmetNote: string;
  conditionLine: string; // the gate summary shown at the top of the page
};

/* ---------------------------------------------------------------- helpers */

function miles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 3958.8;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Is azimuth `az` inside the open-horizon arc [min,max], including wraps past 360? */
function inArc(min: number, max: number, az: number): boolean {
  return min <= max ? az >= min && az <= max : az >= min || az <= max;
}

const has = (place: Place, tag: string) => place.tags.split(",").includes(tag);
const nightlifeKind = (place: Place) =>
  ["bar", "pub", "nightclub"].includes(place.kind) || has(place, "nightlife");
const pref = (prefs: RankContext["prefs"], key: string, val: string) =>
  !!prefs?.[key]?.includes(val);

/* ----------------------------------------------------------------- score */

type Scored = { place: Place; score: number; reasons: string[]; penalties: string[] };

function scorePlace(place: Place, ctx: RankContext, hint: ReturnType<typeof conditions>): Scored {
  const reasons: string[] = [];
  const penalties: string[] = [];
  let score = 0;

  const outdoor = !place.indoor;
  const exposed = place.kind === "beach" || place.kind === "waterfront" || place.elevation >= 180;
  const sunsetSpot =
    has(place, "sunset") ||
    ((place.kind === "viewpoint" || place.kind === "beach") &&
      inArc(place.bearingMin, place.bearingMax, hint.sunsetAzimuth));

  // --- Distance: nearer is better, but gently (everything here is one city). ---
  const d = miles(ctx.origin.lat, ctx.origin.lng, place.lat, place.lng);
  score += Math.max(0, 10 - d) * 0.7;
  const distPref = ctx.prefs?.distance ?? [];
  if (distPref.includes("On foot") && d > 2) {
    score -= (d - 2) * 3;
    if (d > 3) penalties.push("too far to walk");
  }

  // --- The star factor: the light right now. ---
  if (hint.phase === "golden" || hint.phase === "sunset") {
    if (sunsetSpot) {
      if (hint.weatherKnown && !hint.clearHorizon) {
        score -= 16;
        penalties.push("low cloud will smother the sunset");
      } else {
        score += 34;
        if (hint.weatherKnown && hint.colourfulSky) {
          score += 12;
          reasons.push("High cloud tonight and an open western horizon — the sunset should catch colour.");
        } else if (hint.weatherKnown) {
          reasons.push("Clear low sky and an open western horizon — a clean sunset from here.");
        } else {
          reasons.push("Faces the sunset with an open western horizon.");
        }
        if (inArc(place.bearingMin, place.bearingMax, hint.sunsetAzimuth)) score += 8;
      }
    }
  } else if (hint.phase === "dark") {
    if (place.lit) {
      score += 10;
      reasons.push("Lit and open after dark.");
    } else if (outdoor) {
      score -= 14;
      penalties.push("unlit — you would not see much after dark");
    }
  } else {
    // daytime
    if (outdoor && (place.kind === "park" || place.kind === "beach")) {
      score += 6;
      reasons.push("Good in daylight — open space to spend a couple of hours.");
    }
  }

  // --- Weather that rules places out. ---
  if (hint.weatherKnown) {
    if (hint.rainy) {
      if (place.indoor) score += 14;
      else {
        score -= 18;
        penalties.push(`rain likely (${ctx.weather!.precipitationChancePct}%)`);
      }
    }
    if (hint.windy && exposed) {
      score -= 15;
      penalties.push(`wind to ${Math.round(ctx.weather!.windKph.max)} kph — rough out in the open`);
    }
    if (hint.cold && outdoor) score -= 5;
  }

  // --- Preferences. ---
  const p = ctx.prefs;
  if (p) {
    if (pref(p, "setting", "Outdoors") && outdoor) score += 6;
    if (pref(p, "setting", "Indoors") && place.indoor) score += 8;
    if (pref(p, "tone", "Quiet") && has(place, "quiet")) {
      score += 8;
      reasons.push("Quiet, the way you like it.");
    }
    if (pref(p, "tone", "Lively")) {
      if (nightlifeKind(place)) { score += 10; reasons.push("Lively, the way you asked."); }
      else if (has(place, "group") || has(place, "date")) score += 6;
      else if (has(place, "quiet")) score -= 6;
    }

    // Who you're going with changes what "good" means.
    if (pref(p, "company", "Friends") && has(place, "group")) score += 5;
    if (pref(p, "company", "Partner") && has(place, "date")) score += 5;
    if (pref(p, "company", "Just me") && has(place, "quiet")) score += 4;

    // Out late: unlit places stop being a good idea after dark.
    if (pref(p, "when", "Late") || pref(p, "when", "Evenings")) {
      if (place.lit) score += 4;
      else if (hint.phase === "dark") {
        score -= 6;
        penalties.push("no lighting after dark");
      }
    }

    if (pref(p, "budget", "Free only") && place.costTier !== "free") score -= 40;
    if (pref(p, "budget", "Cheap") && (place.costTier === "free" || place.costTier === "cheap")) score += 4;

    const interestMap: Record<string, (pl: Place) => boolean> = {
      Sunsets: (pl) => has(pl, "sunset") || pl.kind === "viewpoint",
      Nature: (pl) => pl.kind === "park" || has(pl, "dogs"),
      Water: (pl) => pl.kind === "beach" || pl.kind === "waterfront",
      Photography: (pl) => pl.kind === "viewpoint" || has(pl, "sunset"),
      Beaches: (pl) => pl.kind === "beach",
      Nightlife: nightlifeKind,
      "Live music": (pl) => nightlifeKind(pl) || has(pl, "music"),
      Food: (pl) => pl.kind === "restaurant" || has(pl, "food"),
      Coffee: (pl) => pl.kind === "cafe" || has(pl, "coffee"),
      Art: (pl) => pl.kind === "museum" || has(pl, "art"),
      History: (pl) => pl.kind === "museum" || has(pl, "history"),
      Markets: (pl) => has(pl, "market"),
      Sport: (pl) => has(pl, "sport"),
    };
    for (const val of p.interests ?? []) {
      if (interestMap[val]?.(place)) score += 7;
    }

    if (pref(p, "avoid", "Crowds") && (has(place, "group") || has(place, "date"))) {
      score -= 8;
      penalties.push("tends to draw a crowd");
    }
    if (pref(p, "avoid", "Loud bars") && nightlifeKind(place)) {
      score -= 30;
      penalties.push("the kind of loud bar you said to skip");
    }
    if (pref(p, "avoid", "Long hikes") && place.kind === "viewpoint" && place.elevation >= 200) {
      score -= 6;
      penalties.push("a real climb to reach");
    }
  }

  return { place, score, reasons, penalties };
}

/**
 * Which of the user's stated preferences nothing here can satisfy.
 *
 * The curated set is a hand-picked list of outdoor places in one city. Ask it
 * for nightlife and the honest answer is "there is none in here", not a
 * quietly re-sorted list of the same parks. Reordering a list that cannot
 * contain the answer looks identical to ignoring the question.
 */
function unmet(places: Place[], ctx: RankContext): string {
  const p = ctx.prefs;
  if (!p) return "";

  const tests: Record<string, (pl: Place) => boolean> = {
    Nightlife: nightlifeKind,
    "Live music": (pl) => nightlifeKind(pl) || has(pl, "music"),
    Food: (pl) => pl.kind === "restaurant" || has(pl, "food"),
    Coffee: (pl) => pl.kind === "cafe" || has(pl, "coffee"),
    Art: (pl) => pl.kind === "museum" || has(pl, "art"),
    History: (pl) => pl.kind === "museum" || has(pl, "history"),
    Markets: (pl) => has(pl, "market"),
    Sport: (pl) => has(pl, "sport"),
  };

  const missing = (p.interests ?? []).filter(
    (want) => tests[want] && !places.some((pl) => tests[want](pl))
  );

  if (pref(p, "setting", "Indoors") && !places.some((pl) => pl.indoor)) missing.push("Indoors");
  if (pref(p, "tone", "Lively") && !places.some(nightlifeKind) && !places.some((pl) => has(pl, "group"))) {
    missing.push("Lively");
  }

  if (!missing.length) return "";
  const list =
    missing.length === 1
      ? missing[0]
      : missing.slice(0, -1).join(", ") + " or " + missing[missing.length - 1];

  return `Nothing in tonight's list is ${list.toLowerCase()} — these are hand-picked outdoor places in one city, and that is the whole set. Ask on the Ask page instead and it will search real venues wherever you are.`;
}

/* ------------------------------------------------------------- conditions */

function conditions(ctx: RankContext) {
  const sun = sunTimes(ctx.now, ctx.origin.lat, ctx.origin.lng);
  const t = ctx.now.getTime();
  const phase: "golden" | "sunset" | "dark" | "day" =
    t >= sun.goldenHourStart.getTime() && t < sun.sunset.getTime()
      ? "golden"
      : t >= sun.sunset.getTime() && t < sun.sunset.getTime() + 20 * 60000
      ? "sunset"
      : t >= sun.sunset.getTime() + 20 * 60000 || t < sun.sunrise.getTime()
      ? "dark"
      : "day";

  const w = ctx.weather;
  const weatherKnown = !!w;
  return {
    sunsetAzimuth: sun.sunsetAzimuth,
    sunset: sun.sunset,
    phase,
    weatherKnown,
    clearHorizon: w ? w.cloudCover.low < 45 : true,
    colourfulSky: w ? w.cloudCover.high >= 25 && w.cloudCover.high <= 80 : false,
    rainy: w ? w.precipitationChancePct >= 45 : false,
    windy: w ? w.windKph.max >= 30 : false,
    cold: w ? w.temperatureC.max < 10 : false,
  };
}

function fmtTime(d: Date): string {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function conditionLine(ctx: RankContext, hint: ReturnType<typeof conditions>): string {
  const parts: string[] = [];
  if (hint.phase === "golden" || hint.phase === "sunset") parts.push(`Sunset around ${fmtTime(hint.sunset)}`);
  else if (hint.phase === "dark") parts.push("After dark");
  else parts.push(`Daylight until ${fmtTime(hint.sunset)}`);

  if (hint.weatherKnown) {
    const w = ctx.weather!;
    parts.push(w.summary);
    if ((hint.phase === "golden" || hint.phase === "sunset") && !hint.clearHorizon)
      parts.push("low cloud is against a clean sunset");
  } else {
    parts.push("forecast unavailable, so the weather gate is off");
  }
  return parts.join(" · ");
}

/* --------------------------------------------------------------- ranker */

export function rankPlaces(places: Place[], ctx: RankContext): RankResult {
  const hint = conditions(ctx);
  const scored = places
    .map((pl) => scorePlace(pl, ctx, hint))
    .sort((a, b) => b.score - a.score);

  const ranked: RankedPlace[] = scored.map((s) => ({
    place: s.place,
    score: s.score,
    reasons: s.reasons,
    reason: s.reasons[0] ?? s.place.blurb.split(". ")[0].replace(/\.$/, "") + ".",
  }));

  const picks = ranked.slice(0, 3);
  const hidden = scored.slice(3);

  // Build the "why hidden" note from the most common penalty among the rest.
  const counts = new Map<string, number>();
  for (const s of hidden) for (const pen of s.penalties) counts.set(pen, (counts.get(pen) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const hiddenNote =
    hidden.length === 0
      ? ""
      : top
      ? `${hidden.length} more hidden — ${top[0]}${top[1] > 1 ? ` at ${top[1]} of them` : ""}.`
      : `${hidden.length} more further down the list.`;

  return {
    picks,
    ranked,
    hiddenCount: hidden.length,
    hiddenNote,
    unmetNote: unmet(places, ctx),
    conditionLine: conditionLine(ctx, hint),
  };
}
