import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { findUserProfile, listSaved } from "@/lib/queries";
import { PREF_GROUPS, parsePrefs } from "@/lib/prefs";
import PlaceCard from "@/components/PlaceCard";

export const dynamic = "force-dynamic";

const HEADING: Record<string, string> = {
  to_try: "Want to try",
  been: "Been there",
  not_for_me: "Not for me",
};

export default async function ProfilePage() {
  const session = await currentUser();
  if (!session) redirect("/login");

  const [user, saved] = await Promise.all([findUserProfile(session.id), listSaved(session.id)]);
  if (!user) redirect("/login");

  const prefs = parsePrefs(user.prefs);
  const answered = PREF_GROUPS.filter((g) => (prefs[g.key] ?? []).length);
  const joined = new Date(user.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const cities = new Set(saved.map((s) => s.place.city));

  const groups = ["to_try", "been", "not_for_me"]
    .map((status) => ({ status, rows: saved.filter((s) => s.saved.status === status) }))
    .filter((g) => g.rows.length);

  return (
    <div className="shell" style={{ paddingTop: 48, paddingBottom: 90 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div>
          <span className="label">Profile</span>
          <h1 className="serif" style={{ fontSize: 46, lineHeight: 1.04, margin: "8px 0 6px", letterSpacing: "-0.6px" }}>
            {user.name ?? "Your places"}
          </h1>
          <p style={{ fontSize: 14.5, color: "var(--dim)", margin: 0 }}>
            {user.email} · joined {joined}
          </p>
        </div>
        <Link href="/onboarding" className="btn btn-ghost" style={{ fontSize: 14.5 }}>Edit preferences</Link>
      </div>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", margin: "28px 0 44px" }}>
        {[
          [saved.length, saved.length === 1 ? "place saved" : "places saved"],
          [saved.filter((s) => s.saved.status === "been").length, "you've been to"],
          [cities.size, cities.size === 1 ? "city" : "cities"],
        ].map(([n, label]) => (
          <div key={String(label)} className="card"
               style={{ padding: "16px 22px", minWidth: 132, display: "flex", flexDirection: "column", gap: 3 }}>
            <span className="serif" style={{ fontSize: 32, lineHeight: 1, color: "var(--amber)" }}>{n}</span>
            <span style={{ fontSize: 12.5, color: "var(--dim)" }}>{label}</span>
          </div>
        ))}
      </div>

      <section style={{ marginBottom: 48 }}>
        <h2 className="label" style={{ display: "block", marginBottom: 16 }}>What Vantage is working from</h2>
        {answered.length === 0 ? (
          <div className="card" style={{ padding: "24px 26px", display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
            <p style={{ fontSize: 15, color: "var(--muted)", margin: 0, lineHeight: 1.6, maxWidth: 560 }}>
              No preferences set yet, so recommendations are ranked on distance alone.
              Nine quick rows fixes that.
            </p>
            <Link href="/onboarding" className="btn btn-primary" style={{ fontSize: 15 }}>Set your preferences</Link>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "24px 48px" }}>
            {answered.map((g) => (
              <div key={g.key} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span className="label">{g.label}</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {(prefs[g.key] ?? []).map((v) => (
                    <span key={v} style={{ background: "var(--amber-soft)", color: "var(--amber)", fontSize: 13,
                                           fontWeight: 600, padding: "7px 14px", borderRadius: 999 }}>{v}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="label" style={{ display: "block", marginBottom: 16 }}>Saved places</h2>
        {saved.length === 0 ? (
          <div className="card" style={{ padding: "40px 34px", textAlign: "center" }}>
            <p style={{ fontSize: 16, color: "var(--muted)", margin: "0 0 20px" }}>
              Nothing saved yet. Open the map and keep the first one worth the drive.
            </p>
            <Link href="/map" className="btn btn-primary">Open the map</Link>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.status} style={{ marginBottom: 40 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 14px", color: "var(--muted)" }}>
                {HEADING[g.status]} · {g.rows.length}
              </h3>
              <div className="grid-cards">
                {g.rows.map((row) => <PlaceCard key={row.saved.id} place={row.place} />)}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
