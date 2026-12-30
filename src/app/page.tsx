import Link from "next/link";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  // The nav already knew who you were; this page did not, so a signed-in
  // visitor was still being told to create an account.
  const user = await currentUser();

  return (
    <div style={{ position: "relative", overflow: "hidden" }}>
      <div style={{
        position: "absolute", top: -260, right: -60, width: 900, height: 900,
        borderRadius: "50%", pointerEvents: "none",
        background: "radial-gradient(circle at 50% 50%, rgba(240,162,75,0.15), rgba(240,162,75,0) 62%)",
      }} />

      <section className="shell" style={{
        display: "flex", alignItems: "center", gap: 48, flexWrap: "wrap",
        paddingTop: 84, paddingBottom: 84, position: "relative",
      }}>
        <div style={{ flex: "1 1 520px", display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--amber)" }} />
            <span className="label">
              {user
                ? `Welcome back${user.name ? `, ${user.name.split(" ")[0]}` : ""}`
                : "Reading the sky where you are, right now"}
            </span>
          </div>

          <h1 className="serif" style={{
            fontSize: "clamp(48px, 7vw, 82px)", lineHeight: 0.99,
            letterSpacing: "-1.4px", margin: 0,
          }}>
            Somewhere good,<br />
            <em style={{ color: "var(--amber)" }}>right now.</em>
          </h1>

          <p style={{
            fontSize: 18.5, lineHeight: 1.62, color: "#C9BCA8", maxWidth: 540, margin: 0,
          }}>
            {user
              ? "Ask for the kind of evening you want and it will name three real places you can reach before the light goes — then keep the conversation going from there."
              : "Tell Vantage what kind of evening you want. It checks the light, the cloud, the wind and the hour where you are — then names three real places you can actually get to before it\u2019s gone."}
          </p>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
            {user ? (
              <>
                <Link href="/ask" className="btn btn-primary" style={{ fontSize: 16, padding: "17px 32px" }}>
                  Ask for somewhere
                </Link>
                <Link href="/map" className="btn btn-ghost" style={{ fontSize: 16, padding: "16px 28px" }}>
                  Open the map
                </Link>
                <Link href="/profile" className="btn btn-ghost" style={{ fontSize: 16, padding: "16px 28px" }}>
                  Your saved places
                </Link>
              </>
            ) : (
              <>
                <Link href="/map" className="btn btn-primary" style={{ fontSize: 16, padding: "17px 32px" }}>
                  Open the map
                </Link>
                <Link href="/signup" className="btn btn-ghost" style={{ fontSize: 16, padding: "16px 28px" }}>
                  Create an account
                </Link>
              </>
            )}
          </div>

          <div style={{ display: "flex", gap: 30, marginTop: 14, flexWrap: "wrap" }}>
            {[
              ["Every place is a real,", "mapped location"],
              ["Hides what the weather", "would ruin"],
              ["Works anywhere", "on Earth"],
            ].map(([a, b]) => (
              <div key={a} style={{ display: "flex", gap: 9, fontSize: 13.5, color: "var(--dim)", lineHeight: 1.5 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--amber)"
                     strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
                     style={{ marginTop: 2, flexShrink: 0 }}>
                  <path d="M20 6L9 17l-5-5" />
                </svg>
                <span>{a}<br />{b}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ flex: "1 1 380px", display: "flex", justifyContent: "center" }}>
          <Globe />
        </div>
      </section>

      <div className="shell" style={{
        borderTop: "1px solid var(--line)", paddingTop: 22, paddingBottom: 34,
        display: "flex", justifyContent: "space-between", gap: 20, flexWrap: "wrap",
        fontSize: 13.5, color: "var(--dim)",
      }}>
        <span>No feed. No swiping. Three places and a reason for each.</span>
        <span>Map data © OpenStreetMap contributors</span>
      </div>
    </div>
  );
}

function Globe() {
  return (
    <svg width="440" height="440" viewBox="0 0 400 400" style={{ maxWidth: "100%" }} aria-hidden="true">
      <defs>
        <radialGradient id="sphere" cx="36%" cy="30%" r="78%">
          <stop offset="0%" stopColor="#38312A" />
          <stop offset="55%" stopColor="#221D18" />
          <stop offset="100%" stopColor="#16120F" />
        </radialGradient>
        <radialGradient id="term" cx="24%" cy="22%" r="72%">
          <stop offset="0%" stopColor="#F0A24B" stopOpacity="0.30" />
          <stop offset="48%" stopColor="#F0A24B" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#7BA6F5" stopOpacity="0.12" />
        </radialGradient>
        <clipPath id="ball"><circle cx="200" cy="200" r="150" /></clipPath>
      </defs>

      <circle cx="200" cy="200" r="176" fill="none" stroke="#2E2820" />
      <circle cx="200" cy="200" r="150" fill="url(#sphere)" />

      <g clipPath="url(#ball)" opacity="0.85">
        <ellipse cx="200" cy="200" rx="150" ry="52" fill="none" stroke="#3E362C" />
        <ellipse cx="200" cy="200" rx="150" ry="104" fill="none" stroke="#332C24" />
        <line x1="50" y1="200" x2="350" y2="200" stroke="#4A4034" />
        <ellipse cx="200" cy="128" rx="132" ry="34" fill="none" stroke="#332C24" />
        <ellipse cx="200" cy="272" rx="132" ry="34" fill="none" stroke="#332C24" />
        <g style={{ transformOrigin: "200px 200px", animation: "spin 44s linear infinite" }}>
          <ellipse cx="200" cy="200" rx="42" ry="150" fill="none" stroke="#4A4034" />
          <ellipse cx="200" cy="200" rx="98" ry="150" fill="none" stroke="#3E362C" />
          <ellipse cx="200" cy="200" rx="138" ry="150" fill="none" stroke="#332C24" />
        </g>
        <circle cx="200" cy="200" r="150" fill="url(#term)" />
      </g>

      <circle cx="200" cy="200" r="150" fill="none" stroke="#554A3C" strokeWidth="1.2" />
      <circle cx="139" cy="152" r="4" fill="#F0A24B" />
      <circle cx="244" cy="131" r="3.2" fill="#7BA6F5" />
      <circle cx="277" cy="221" r="3.2" fill="#7BA6F5" />
      <circle cx="167" cy="264" r="3.2" fill="#7BA6F5" />
      <style>{`@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }`}</style>
    </svg>
  );
}
