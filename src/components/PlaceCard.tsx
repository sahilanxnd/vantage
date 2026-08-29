import Link from "next/link";

export default function PlaceCard({
  place,
  rank,
  reason,
}: {
  place: { slug: string; name: string; city: string; kind: string; elevation: number; blurb: string; tags: string };
  rank?: number;
  /** Why the ranker chose this one — shown in place of the blurb when present. */
  reason?: string;
}) {
  return (
    <Link href={`/spot/${place.slug}`} className="card"
          style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{
        height: 108,
        background: rank
          ? "linear-gradient(165deg, #8A552C, #2A231C)"
          : "linear-gradient(165deg, #3E3A31, #211D18)",
        position: "relative",
      }}>
        {rank && (
          <span style={{
            position: "absolute", top: 12, left: 13, width: 24, height: 24, borderRadius: "50%",
            background: "var(--amber)", color: "#14110E", fontSize: 12.5, fontWeight: 800,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>{rank}</span>
        )}
      </div>
      <div style={{ padding: "15px 17px 18px", display: "flex", flexDirection: "column", gap: 7 }}>
        <span style={{ fontSize: 16.5, fontWeight: 700 }}>{place.name}</span>
        <span style={{ fontSize: 12.5, color: "var(--dim)", fontWeight: 500 }}>
          {place.city} · {place.kind}{place.elevation ? ` · ${place.elevation} m` : ""}
        </span>
        {reason ? (
          <span style={{ fontSize: 13.5, color: "var(--amber)", lineHeight: 1.5, fontWeight: 500 }}>{reason}</span>
        ) : (
          <span style={{ fontSize: 13.5, color: "#C9BCA8", lineHeight: 1.5 }}>{place.blurb}</span>
        )}
      </div>
    </Link>
  );
}
