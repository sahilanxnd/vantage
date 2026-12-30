import Link from "next/link";
import { currentUser } from "@/lib/session";
import Logo from "./Logo";
import LogoutButton from "./LogoutButton";
import AskStatus from "./AskStatus";

const LINKS = [
  { href: "/ask", label: "Ask" },
  { href: "/tonight", label: "Tonight" },
  { href: "/map", label: "Map" },
];

export default async function NavBar() {
  const user = await currentUser();

  return (
    <header
      style={{
        position: "sticky", top: 0, zIndex: 40,
        background: "rgba(20,17,14,0.86)", backdropFilter: "blur(14px)",
        borderBottom: "1px solid var(--line)",
      }}
    >
      <nav
        className="shell nav-row"
        style={{ display: "flex", alignItems: "center", gap: 28, height: "var(--nav-h)" }}
      >
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <Logo size={20} />
          <span className="serif" style={{ fontSize: 22 }}>Vantage</span>
        </Link>

        <div className="nav-links" style={{ display: "flex", gap: 22, fontSize: 14.5, fontWeight: 500 }}>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} style={{ color: "var(--muted)" }}>
              {l.label}
            </Link>
          ))}
          {user && (
            <Link href="/profile" style={{ color: "var(--muted)" }}>Profile</Link>
          )}
        </div>

        <div className="nav-gap" style={{ flexGrow: 1 }} />

        <AskStatus />

        {user ? (
          <div className="nav-auth" style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Link href="/profile" className="nav-who" style={{ fontSize: 13.5, color: "var(--dim)" }}>
              {user.name ?? user.email}
            </Link>
            <LogoutButton />
          </div>
        ) : (
          <div className="nav-auth" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Link href="/login" className="chip">Log in</Link>
            <Link href="/signup" className="btn btn-primary" style={{ padding: "10px 20px", fontSize: 14.5 }}>
              Get started
            </Link>
          </div>
        )}
      </nav>
    </header>
  );
}
