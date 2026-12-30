"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import * as store from "@/lib/askStore";

/**
 * Shows in the nav while a search is running, from anywhere in the app.
 *
 * The request now outlives the Ask page, which is only useful if you can tell
 * that it does. Without this, wandering off to Profile looks exactly like
 * cancelling — you get back and the answer has simply appeared, or it hasn't,
 * and either way you spent the wait unsure.
 */
export default function AskStatus() {
  const { busy, turns } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot
  );

  // Once it lands, say so until they go and look.
  const unread = !busy && turns.length > 0 && !!turns[turns.length - 1]?.reply;

  if (!busy && !unread) return null;

  return (
    <Link
      href="/ask"
      style={{
        display: "inline-flex", alignItems: "center", gap: 7,
        fontSize: 12.5, fontWeight: 600, padding: "6px 13px", borderRadius: 999,
        color: busy ? "var(--amber)" : "var(--muted)",
        background: busy ? "var(--amber-soft)" : "transparent",
        border: `1px solid ${busy ? "rgba(240,162,75,0.35)" : "var(--line)"}`,
        whiteSpace: "nowrap",
      }}
    >
      <span
        aria-hidden
        style={{
          width: 7, height: 7, borderRadius: "50%",
          background: busy ? "var(--amber)" : "var(--dim)",
          animation: busy ? "pulse 1.4s ease-in-out infinite" : undefined,
        }}
      />
      {busy ? "Still searching…" : "Answer ready"}
    </Link>
  );
}
