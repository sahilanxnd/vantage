"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { buildMapHref } from "@/lib/mapLink";

type Pick_ = {
  name: string; lat: number; lng: number; kind: string;
  distance_miles: number; why: string;
  nearby?: { name: string; kind: string; distance_miles: number }[];
};

type Result = {
  answer: string;
  picks: Pick_[];
  unverified: string[];
  excluded?: string[];
  steps: { tool: string; input: any; ok: boolean; summary: string }[];
};

const EXAMPLES = [
  "A crowded bar I can take my girlfriend to on Wednesday — cool but not windy, college crowd. Within 25 miles. Also find a liquor store within a mile of it.",
  "Somewhere quiet to read for two hours this afternoon, walking distance.",
  "Best spot to watch the sunset tonight if the sky cooperates.",
];

const TOOL_LABEL: Record<string, string> = {
  get_weather: "Checked the forecast",
  search_places: "Searched for places",
  search_near_place: "Searched around that place",
};

export default function AskAgent() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [where, setWhere] = useState<{ lat: number; lng: number; label: string }>({
    lat: 37.7749, lng: -122.4194, label: "San Francisco",
  });
  const [locating, setLocating] = useState(false);
  const [stopped, setStopped] = useState(false);

  // Holds the in-flight request so it can genuinely be cancelled. Without this,
  // "stop" would only hide the spinner while the request kept running and
  // eventually wrote its answer over whatever the user had moved on to.
  const inFlight = useRef<AbortController | null>(null);

  function stop() {
    inFlight.current?.abort();
    inFlight.current = null;
    setBusy(false);
    setStopped(true);
  }

  function useMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setWhere({ lat: p.coords.latitude, lng: p.coords.longitude, label: "your location" });
        setLocating(false);
      },
      () => setLocating(false),
      { timeout: 8000 }
    );
  }

  async function ask(q?: string) {
    if (busy) return;                       // one question at a time
    const message = (q ?? text).trim();
    if (message.length < 3) return;

    const controller = new AbortController();
    inFlight.current = controller;

    setText(message);
    setBusy(true);
    setStopped(false);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          lat: where.lat,
          lng: where.lng,
          placeLabel: where.label,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
        signal: controller.signal,
      });

      const body = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;           // user moved on
      if (!res.ok) setError(body.error ?? "That didn't work.");
      else setResult(body);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return; // stopping isn't failing
      setError("Could not reach the server.");
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
        <textarea
          className="input"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask(); }}
          placeholder="Tell me what kind of evening you want, in your own words…"
          readOnly={busy}
          aria-busy={busy}
          style={{
            resize: "vertical", lineHeight: 1.6,
            // readOnly rather than disabled: the question stays legible while
            // it runs, which matters when an answer takes twenty seconds.
            opacity: busy ? 0.6 : 1,
            cursor: busy ? "not-allowed" : "text",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {busy ? (
            <>
              <button className="btn btn-ghost" onClick={stop}>
                Stop and ask something else
              </button>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>
                Working… you can stop any time.
              </span>
            </>
          ) : (
            <>
              <button className="btn btn-primary" onClick={() => ask()} disabled={text.trim().length < 3}>
                Ask
              </button>
              <button className="chip" onClick={useMyLocation} disabled={locating}>
                {locating ? "Finding you…" : `Searching near ${where.label}`}
              </button>
              <span style={{ fontSize: 12.5, color: "var(--dim)" }}>⌘/Ctrl + Enter</span>
            </>
          )}
        </div>
      </div>

      {!result && !busy && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span className="label">Try one</span>
          {EXAMPLES.map((e) => (
            <button key={e} onClick={() => ask(e)} disabled={busy} className="card"
                    style={{ textAlign: "left", padding: "13px 16px", fontSize: 14.5,
                             color: "var(--muted)", lineHeight: 1.55, cursor: "pointer", font: "inherit" }}>
              {e}
            </button>
          ))}
        </div>
      )}

      {busy && (
        <div className="card" style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Working through it…</span>
          <span style={{ fontSize: 13.5, color: "var(--dim)", lineHeight: 1.6 }}>
            Reading your request, checking the forecast, then searching for real places.
            A chained question can take twenty seconds or so.
          </span>
        </div>
      )}

      {stopped && !busy && !result && (
        <div className="card" style={{ padding: "16px 20px", fontSize: 14.5, color: "var(--muted)" }}>
          Stopped. Ask something else whenever you&rsquo;re ready &mdash; nothing was saved.
        </div>
      )}

      {error && <div className="error">{error}</div>}

      {result && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {result.steps.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              <span className="label">What it did</span>
              {result.steps.map((s, i) => (
                <div key={i} style={{ display: "flex", gap: 10, alignItems: "baseline", fontSize: 13.5 }}>
                  <span style={{ color: s.ok ? "var(--amber)" : "var(--danger)", fontWeight: 700, minWidth: 16 }}>
                    {i + 1}
                  </span>
                  <span style={{ color: "var(--muted)" }}>
                    {TOOL_LABEL[s.tool] ?? s.tool} — <span style={{ color: "var(--dim)" }}>{s.summary}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          <p style={{ fontSize: 17.5, lineHeight: 1.65, color: "#E4DACA", margin: 0 }}>
            {result.answer}
          </p>

          {result.picks.length > 0 && (
            <Link href={buildMapHref(result.picks, 0)} className="btn btn-primary"
                  style={{ alignSelf: "flex-start", fontSize: 14.5 }}>
              Show all {result.picks.length} on the map
            </Link>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {result.picks.map((p, i) => (
              <div key={p.name + i} className="card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 14 }}>
                  <span style={{ fontSize: 19, fontWeight: 700 }}>{p.name}</span>
                  <span style={{ fontSize: 12.5, color: "var(--dim)", whiteSpace: "nowrap" }}>
                    {p.kind} · {p.distance_miles} mi
                  </span>
                </div>
                <span style={{ fontSize: 14.5, lineHeight: 1.6, color: "#C9BCA8" }}>{p.why}</span>

                {!!p.nearby?.length && (
                  <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 5 }}>
                    <span className="label">Nearby</span>
                    {p.nearby.map((n) => (
                      <span key={n.name} style={{ fontSize: 13.5, color: "var(--muted)" }}>
                        {n.name} — {n.kind.replace("_", " ")}, {n.distance_miles} mi
                      </span>
                    ))}
                  </div>
                )}

                <Link href={buildMapHref(result.picks, i)}
                      style={{ fontSize: 13, color: "var(--amber)", fontWeight: 600 }}>
                  See it on the Vantage map →
                </Link>
              </div>
            ))}
          </div>

          {!!result.unverified?.length && (
            <div style={{ background: "rgba(123,166,245,0.07)", border: "1px solid rgba(123,166,245,0.28)",
                          borderRadius: 14, padding: "16px 20px", display: "flex", flexDirection: "column", gap: 9 }}>
              <span className="label" style={{ color: "var(--dusk)" }}>What it couldn&rsquo;t check</span>
              {result.unverified.map((u, i) => (
                <span key={i} style={{ fontSize: 14, lineHeight: 1.6, color: "#BFCBE0" }}>· {u}</span>
              ))}
            </div>
          )}

          {!!result.excluded?.length && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="label">Ruled out</span>
              {result.excluded.map((x, i) => (
                <span key={i} style={{ fontSize: 13.5, color: "var(--dim)", lineHeight: 1.55 }}>· {x}</span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
