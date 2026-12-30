/**
 * Turn a place name into coordinates, so a search isn't confined to wherever
 * the user happens to be standing. "Nightclubs in New Delhi" and "somewhere
 * near my friend's place in Berlin next Friday" are ordinary requests — people
 * plan ahead and plan elsewhere.
 *
 * Nominatim is OpenStreetMap's own geocoder: free, worldwide, no key. It asks
 * that clients identify themselves and keep to about one request a second,
 * which a single agent turn comfortably respects.
 */
const NOMINATIM = "https://nominatim.openstreetmap.org/search";

export type GeocodeHit = {
  name: string;
  lat: number;
  lng: number;
  kind: string;
  country?: string;
};

export async function findLocation(query: string): Promise<{
  matches: GeocodeHit[];
  note: string;
}> {
  const url =
    `${NOMINATIM}?format=jsonv2&limit=4&addressdetails=1&q=${encodeURIComponent(query)}`;

  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "vantage/0.1 (student project)" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Geocoder returned HTTP ${res.status}`);

  const rows = await res.json();
  const matches: GeocodeHit[] = (Array.isArray(rows) ? rows : [])
    .map((r: any) => {
      const lat = parseFloat(r.lat), lng = parseFloat(r.lon);
      if (!isFinite(lat) || !isFinite(lng)) return null;
      return {
        name: r.display_name ?? r.name ?? query,
        lat,
        lng,
        kind: r.addresstype ?? r.type ?? "place",
        country: r.address?.country,
      } as GeocodeHit;
    })
    .filter(Boolean) as GeocodeHit[];

  return {
    matches,
    note: matches.length
      ? "Use the coordinates of the best match as the centre of your searches. " +
        "If several matches look plausible and they are far apart, say which one " +
        "you picked rather than choosing silently. Times and opening hours at " +
        "that location are local to it, not to the user's own timezone."
      : `Nothing matched "${query}". Ask the user to be more specific rather than guessing at coordinates.`,
  };
}
