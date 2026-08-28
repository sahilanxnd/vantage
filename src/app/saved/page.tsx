import Link from "next/link";
import { listSaved } from "@/lib/queries";
import { currentUser } from "@/lib/session";
import PlaceCard from "@/components/PlaceCard";

export const dynamic = "force-dynamic";

const HEADING: Record<string, string> = {
  to_try: "Want to try",
  been: "Been there",
  not_for_me: "Not for me",
};

export default async function SavedPage() {
  const user = await currentUser();

  if (!user) {
    return (
      <div className="shell" style={{ paddingTop: 80, paddingBottom: 100, maxWidth: 560 }}>
        <h1 className="serif" style={{ fontSize: 42, lineHeight: 1.06, margin: "0 0 12px" }}>
          Your saved places live here
        </h1>
        <p style={{ fontSize: 15.5, color: "var(--muted)", lineHeight: 1.6, margin: "0 0 26px" }}>
          Log in and anything you keep follows you between your laptop and your phone.
        </p>
        <div style={{ display: "flex", gap: 12 }}>
          <Link href="/login" className="btn btn-primary">Log in</Link>
          <Link href="/signup" className="btn btn-ghost">Create an account</Link>
        </div>
      </div>
    );
  }

  const saved = await listSaved(user.id);

  const groups = ["to_try", "been", "not_for_me"]
    .map((status) => ({ status, rows: saved.filter((s) => s.saved.status === status) }))
    .filter((g) => g.rows.length);

  return (
    <div className="shell" style={{ paddingTop: 48, paddingBottom: 80 }}>
      <span className="label">Saved</span>
      <h1 className="serif" style={{ fontSize: 44, lineHeight: 1.05, margin: "8px 0 8px", letterSpacing: "-0.5px" }}>
        Places you kept
      </h1>
      <p style={{ fontSize: 14.5, color: "var(--dim)", margin: "0 0 34px" }}>
        {saved.length} saved · {saved.filter((s) => s.saved.status === "been").length} you&rsquo;ve been to
      </p>

      {saved.length === 0 ? (
        <div className="card" style={{ padding: "40px 34px", textAlign: "center" }}>
          <p style={{ fontSize: 16, color: "var(--muted)", margin: "0 0 20px" }}>
            Nothing saved yet. Open the map and keep the first one that looks worth the drive.
          </p>
          <Link href="/map" className="btn btn-primary">Open the map</Link>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.status} style={{ marginBottom: 40 }}>
            <h2 className="label" style={{ display: "block", marginBottom: 16 }}>
              {HEADING[g.status]} · {g.rows.length}
            </h2>
            <div className="grid-cards">
              {g.rows.map((row) => <PlaceCard key={row.saved.id} place={row.place} />)}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
