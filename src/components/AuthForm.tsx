"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSignup = mode === "signup";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const data = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Something went wrong. Try again.");
      setBusy(false);
      return;
    }

    router.push(isSignup ? "/onboarding" : "/tonight");
    router.refresh();
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {error && <div className="error">{error}</div>}

      {isSignup && (
        <div className="field">
          <label htmlFor="name">What should we call you?</label>
          <input id="name" name="name" className="input" placeholder="Optional" autoComplete="name" />
        </div>
      )}

      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required className="input"
               placeholder="you@example.com" autoComplete="email" />
      </div>

      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required minLength={8} className="input"
               placeholder={isSignup ? "At least 8 characters" : ""}
               autoComplete={isSignup ? "new-password" : "current-password"} />
      </div>

      <button type="submit" className="btn btn-primary" disabled={busy} style={{ marginTop: 4 }}>
        {busy ? "One moment…" : isSignup ? "Create account" : "Log in"}
      </button>

      <p style={{ fontSize: 14, color: "var(--dim)", margin: 0 }}>
        {isSignup ? "Already have an account? " : "New here? "}
        <Link href={isSignup ? "/login" : "/signup"} style={{ color: "var(--amber)" }}>
          {isSignup ? "Log in" : "Create one"}
        </Link>
      </p>
    </form>
  );
}
