import type { MapPlace } from "@/components/MapView";

/**
 * Agent results are real OpenStreetMap places that aren't in our database, so
 * they have no slug and no row to link to. Rather than sending people off to
 * openstreetmap.org — losing them to another site mid-task — we carry the
 * results in the URL and render them on our own map.
 *
 * Format: name~lat~lng, entries separated by ";". Compact enough for three or
 * four places, and readable in the address bar, which helps when debugging.
 */
export type AgentPick = { name: string; lat: number; lng: number; kind?: string };

export function buildMapHref(picks: AgentPick[], focusIndex = 0): string {
  const p = picks
    .slice(0, 8)
    .map((x) => [x.name.replace(/[~;]/g, " "), x.lat.toFixed(6), x.lng.toFixed(6), x.kind ?? ""].join("~"))
    .join(";");
  return `/map?p=${encodeURIComponent(p)}&focus=${focusIndex}`;
}

export function parseMapParam(raw: string | undefined, focus = 0): MapPlace[] {
  if (!raw) return [];
  const out: MapPlace[] = [];

  raw.split(";").forEach((entry, i) => {
    const [name, lat, lng, kind] = entry.split("~");
    const la = Number(lat), ln = Number(lng);
    if (!name || !isFinite(la) || !isFinite(ln)) return;
    out.push({
      id: `agent:${i}`,
      slug: "",                       // no detail page — see MapView
      name,
      city: "",
      kind: kind || "place",
      lat: la,
      lng: ln,
      elevation: 0,
      blurb: "From your search on the Ask page.",
      note: "",
      tags: "",
    });
  });

  // Put the focused one first; MapView flies to whatever is at index 0.
  if (focus > 0 && focus < out.length) {
    const [picked] = out.splice(focus, 1);
    out.unshift(picked);
  }
  return out;
}
