"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PREF_GROUPS as GROUPS } from "@/lib/prefs";

// Every group is multi-select — pick as many as fit. `exclusive` marks the
// neutral catch-all options ("No preference", "Nothing"…) that can't coexist
// with a real choice: picking one clears the rest, picking a real one clears it.


export default function Onboarding() {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  function toggle(key: string, value: string, exclusive: string[]) {
    setAnswers((prev) => {
      const current = prev[key] ?? [];
      // Toggling off is always just removal.
      if (current.includes(value)) {
        return { ...prev, [key]: current.filter((v) => v !== value) };
      }
      // Turning on an exclusive option replaces everything else in the group.
      if (exclusive.includes(value)) {
        return { ...prev, [key]: [value] };
      }
      // Turning on a real option drops any exclusive option, then adds it.
      const kept = current.filter((v) => !exclusive.includes(v));
      return { ...prev, [key]: [...kept, value] };
    });
  }

  async function save() {
    setBusy(true);
    await fetch("/api/prefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answers),
    });
    router.push("/tonight");
    router.refresh();
  }

  const answered = Object.values(answers).filter((v) => v.length).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
      <div style={{
        display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "28px 56px",
      }}>
        {GROUPS.map((g) => (
          <div key={g.key} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <span className="label">{g.label}</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
              {g.options.map((o) => (
                <button key={o} type="button" className="chip"
                        data-on={(answers[g.key] ?? []).includes(o)}
                        onClick={() => toggle(g.key, o, g.exclusive ?? [])}>
                  {o}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
        <button className="btn btn-primary" onClick={save} disabled={busy} style={{ fontSize: 16, padding: "16px 34px" }}>
          {busy ? "Saving…" : "Show me tonight"}
        </button>
        <button className="btn btn-ghost" onClick={() => router.push("/tonight")} style={{ fontSize: 15 }}>
          Skip — just show me what&rsquo;s nearby
        </button>
        <span style={{ fontSize: 13, color: "var(--dim)" }}>{answered} of {GROUPS.length} answered</span>
      </div>
    </div>
  );
}
