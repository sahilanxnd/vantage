import Link from "next/link";
import { listPlacesByElevation } from "@/lib/queries";
import { currentUser } from "@/lib/session";
import PlaceCard from "@/components/PlaceCard";

export const dynamic = "force-dynamic";

export default async function TonightPage() {
  const user = await currentUser();
  const places = await listPlacesByElevation();

  // TODO: this is where the ranker goes — weather gate, then preference match,
  // then distance. For now it is elevation order so the page has something real.
  const picks = places.filter((p) => p.kind === "viewpoint").slice(0, 3);
  const rest = places.filter((p) => !picks.some((q) => q.id === p.id));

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

      <p style={{ fontSize: 15, color: "var(--dim)", maxWidth: 620, lineHeight: 1.6, margin: "14px 0 30px" }}>
        Ranked by elevation for now — the weather gate and your preferences plug in here next.
      </p>

      <div className="grid-cards">
        {picks.map((p, i) => <PlaceCard key={p.id} place={p} rank={i + 1} />)}
      </div>

      <h2 className="label" style={{ display: "block", margin: "44px 0 16px" }}>
        Everything else mapped nearby
      </h2>
      <div className="grid-cards">
        {rest.map((p) => <PlaceCard key={p.id} place={p} />)}
      </div>
    </div>
  );
}
