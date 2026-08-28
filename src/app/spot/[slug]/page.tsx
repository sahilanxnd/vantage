import Link from "next/link";
import { notFound } from "next/navigation";
import { findPlaceBySlug, findSaved } from "@/lib/queries";
import { currentUser } from "@/lib/session";
import SaveButton from "@/components/SaveButton";

export const dynamic = "force-dynamic";

export default async function SpotPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const user = await currentUser();
  const place = await findPlaceBySlug(slug);

  if (!place) notFound();

  const saved = user ? await findSaved(user.id, place.id) : null;

  const facts: [string, string][] = [
    ["Kind", place.kind],
    ["Elevation", place.elevation ? `${place.elevation} m` : "At sea level"],
    ["Unblocked view", `${place.bearingMin}° to ${place.bearingMax}°`],
    ["Cost", place.costTier],
    ["Lit after dark", place.lit ? "Yes" : "No"],
  ];

  return (
    <div className="shell" style={{ paddingTop: 40, paddingBottom: 80, maxWidth: 820 }}>
      <Link href="/map" style={{ fontSize: 14, color: "var(--muted)" }}>← Back to the map</Link>

      <h1 className="serif" style={{ fontSize: 48, lineHeight: 1.03, margin: "20px 0 8px", letterSpacing: "-0.6px" }}>
        {place.name}
      </h1>
      <p style={{ fontSize: 14.5, color: "var(--dim)", margin: "0 0 26px" }}>
        {place.city}, {place.country} · {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
      </p>

      <p style={{ fontSize: 17, lineHeight: 1.65, color: "#C9BCA8", margin: "0 0 20px" }}>
        {place.blurb}
      </p>

      {place.note && (
        <div className="card" style={{ padding: "16px 20px", marginBottom: 28 }}>
          <span className="label">Worth knowing</span>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "#C9BCA8", margin: "8px 0 0" }}>{place.note}</p>
        </div>
      )}

      <div className="card" style={{ padding: "6px 20px", marginBottom: 28 }}>
        {facts.map(([k, v]) => (
          <div key={k} style={{
            display: "flex", justifyContent: "space-between", alignItems: "baseline",
            padding: "12px 0", borderBottom: "1px solid var(--line)",
          }}>
            <span style={{ fontSize: 13.5, color: "var(--muted)" }}>{k}</span>
            <span style={{ fontSize: 14, fontWeight: 600, textTransform: "capitalize" }}>{v}</span>
          </div>
        ))}
      </div>

      <SaveButton placeId={place.id} initial={saved?.status ?? null} signedIn={!!user} />

      <p style={{ fontSize: 12.5, color: "var(--dim)", marginTop: 34 }}>
        Conditions, sun path and drive time land here once the weather layer is wired.
      </p>
    </div>
  );
}
