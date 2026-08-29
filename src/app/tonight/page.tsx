import Link from "next/link";
import { listPlaces } from "@/lib/queries";
import { currentUser } from "@/lib/session";
import { getWeatherWindow, type WeatherWindow } from "@/lib/agent/weather";
import { rankPlaces } from "@/lib/rank";
import PlaceCard from "@/components/PlaceCard";

export const dynamic = "force-dynamic";

// Until per-user location lands, rank around the city the curated set covers.
const ORIGIN = { lat: 37.7749, lng: -122.4194 };

export default async function TonightPage() {
  const user = await currentUser();
  const places = await listPlaces();

  let prefs: Record<string, string[]> | undefined;
  try {
    prefs = user?.prefs ? JSON.parse(user.prefs) : undefined;
  } catch {
    prefs = undefined;
  }

  const now = new Date();
  let weather: WeatherWindow | undefined;
  try {
    const end = new Date(now.getTime() + 3 * 3600_000);
    weather = await getWeatherWindow(ORIGIN.lat, ORIGIN.lng, now.toISOString(), end.toISOString());
  } catch {
    weather = undefined; // ranker drops the weather gate and says so
  }

  const { picks, ranked, hiddenNote, conditionLine } = rankPlaces(places, {
    now,
    origin: ORIGIN,
    weather,
    prefs,
  });

  const rest = ranked.slice(3);

  return (
    <div className="shell" style={{ paddingTop: 48, paddingBottom: 80 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20, flexWrap: "wrap" }}>
        <div>
          <span className="label">Tonight</span>
          <h1 className="serif" style={{ fontSize: 44, lineHeight: 1.05, margin: "8px 0 0", letterSpacing: "-0.5px" }}>
            {user?.name ? `Three for you, ${user.name}.` : "Three for tonight."}
          </h1>
        </div>
        <Link href="/map" className="btn btn-ghost" style={{ fontSize: 14.5 }}>See them on the map</Link>
      </div>

      <p style={{ fontSize: 14.5, color: "var(--muted)", maxWidth: 640, lineHeight: 1.6, margin: "14px 0 30px" }}>
        {conditionLine}
      </p>

      <div className="grid-cards">
        {picks.map((r, i) => (
          <PlaceCard key={r.place.id} place={r.place} rank={i + 1} reason={r.reason} />
        ))}
      </div>

      {hiddenNote && (
        <p style={{ fontSize: 13, color: "var(--dim)", margin: "18px 2px 0" }}>{hiddenNote}</p>
      )}

      {rest.length > 0 && (
        <>
          <h2 className="label" style={{ display: "block", margin: "44px 0 16px" }}>
            Everything else, ranked
          </h2>
          <div className="grid-cards">
            {rest.map((r) => (
              <PlaceCard key={r.place.id} place={r.place} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
