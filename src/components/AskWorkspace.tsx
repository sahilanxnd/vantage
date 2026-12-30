"use client";

import { useState, useRef, useEffect, useSyncExternalStore } from "react";
import MapView, { type MapPlace } from "./MapView";
import * as store from "@/lib/askStore";
import type { Pick_, Turn } from "@/lib/askStore";
import { DEMO_QUESTIONS } from "@/data/demoQuestions";

// The examples are exactly the questions that have recorded answers, so
// clicking one replays a real run instantly and costs nothing. Keeping the
// two lists identical is the point — see src/data/demoQuestions.ts.
const EXAMPLES = DEMO_QUESTIONS;

const TOOL_LABEL: Record<string, string> = {
  get_weather: "Checked the forecast",
  search_places: "Searched for places",
  search_near_place: "Searched around that place",
  read_reviews: "Read reviews",
  find_location: "Found the location",
};

/** Agent results are real places with no row in our database — see mapLink.ts. */
function toMapPlaces(picks: Pick_[], offset = 0): MapPlace[] {
  return picks.map((p, i) => ({
    id: `agent:${offset}:${i}`,
    slug: "",
    name: p.name,
    city: "",
    kind: p.kind || "place",
    lat: p.lat,
    lng: p.lng,
    elevation: 0,
    blurb: p.why,
    note: "",
    tags: "",
  }));
}

export default function AskWorkspace({ places }: { places: MapPlace[] }) {
  // The conversation lives outside React so it survives navigation — see
  // askStore.ts. This component is now a view over it, owning nothing.
  const { turns, text, busy, stopped, where } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot
  );
  const scroller = useRef<HTMLDivElement>(null);
  const [locating, setLocating] = useState(false);

  // Every place named so far, so the map keeps earlier answers visible while a
  // conversation develops rather than wiping them on each new question.
  const pinned = turns.flatMap((t, i) => (t.reply ? toMapPlaces(t.reply.picks, i) : []));
  const latest = turns.length ? turns[turns.length - 1] : null;
  const focus = latest?.reply ? toMapPlaces(latest.reply.picks, turns.length - 1) : [];
  const agentPlaces = [...focus, ...pinned.filter((p) => !focus.some((f) => f.name === p.name))];

  // Read storage after mount, never during render — reading it while rendering
  // would make the server's markup and the client's first render disagree.
  useEffect(() => { store.hydrate(); }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  const ask = (q?: string) => store.ask(q ?? text);

  function useMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        store.setWhere({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "your location" });
        setLocating(false);
      },
      () => setLocating(false),
      { timeout: 8000 }
    );
  }

  return (
    <div className="ws-shell" style={{ display: "flex", overflow: "hidden" }}>

      {/* conversation */}
      <div className="ws-chat" style={{
        width: 500, flexShrink: 0, display: "flex", flexDirection: "column",
        borderRight: "1px solid var(--line)", background: "var(--bg)",
      }}>
        <div ref={scroller} style={{ flex: 1, overflowY: "auto", padding: "24px 24px 8px" }}>
          {turns.length === 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <h1 className="serif" style={{ fontSize: 30, lineHeight: 1.1, margin: 0 }}>
                Say it however you&rsquo;d say it to a friend.
              </h1>
              <p style={{ fontSize: 14.5, color: "var(--muted)", lineHeight: 1.6, margin: 0 }}>
                Ask for several things at once, then keep going &mdash; &ldquo;somewhere quieter
                than that&rdquo; works, because it remembers what it just told you. Name any city
                and any day, anywhere in the world; it only starts from where you are.
              </p>
              <span className="label">Try one</span>
              {EXAMPLES.map((e) => (
                <button key={e} onClick={() => ask(e)} disabled={busy} className="card"
                        style={{ textAlign: "left", padding: "12px 14px", fontSize: 14,
                                 color: "var(--muted)", lineHeight: 1.5, cursor: "pointer", font: "inherit" }}>
                  {e}
                </button>
              ))}
            </div>
          )}

          {turns.map((turn, ti) => (
            <div key={ti} style={{ marginBottom: 26 }}>
              <div style={{
                background: "var(--amber-soft)", border: "1px solid rgba(240,162,75,0.25)",
                borderRadius: 14, padding: "12px 15px", fontSize: 14.5, lineHeight: 1.55,
                marginBottom: 14,
              }}>
                {turn.question}
              </div>

              {turn.reply && (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {turn.reply.steps.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      <span className="label">What it did</span>
                      {turn.reply.steps.map((s, i) => (
                        <div key={i} style={{ display: "flex", gap: 8, fontSize: 12.5, lineHeight: 1.5 }}>
                          <span style={{ color: s.ok ? "var(--amber)" : "var(--danger)", fontWeight: 700 }}>{i + 1}</span>
                          <span style={{ color: "var(--muted)" }}>
                            {TOOL_LABEL[s.tool] ?? s.tool} — <span style={{ color: "var(--dim)" }}>{s.summary}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <p style={{ fontSize: 15.5, lineHeight: 1.65, color: "#E4DACA", margin: 0 }}>
                    {turn.reply.answer}
                  </p>

                  {turn.reply.picks.map((p, i) => (
                    <div key={p.name + i} className="card" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 7 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                        <span style={{ fontSize: 16, fontWeight: 700 }}>{p.name}</span>
                        <span style={{ fontSize: 11.5, color: "var(--dim)", whiteSpace: "nowrap" }}>
                          {p.kind} · {p.distance_miles} mi
                        </span>
                      </div>
                      <span style={{ fontSize: 13.5, lineHeight: 1.55, color: "#C9BCA8" }}>{p.why}</span>
                      {!!p.nearby?.length && (
                        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                          <span className="label">Nearby</span>
                          {p.nearby.map((nb) => (
                            <span key={nb.name} style={{ fontSize: 12.5, color: "var(--muted)" }}>
                              {nb.name} — {nb.kind.replace("_", " ")}, {nb.distance_miles} mi
                            </span>
                          ))}
                        </div>
                      )}
                      {(p.opening_hours || p.phone) && (
                        <span style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
                          {p.opening_hours}
                          {p.opening_hours && p.phone ? " · " : ""}
                          {p.phone}
                        </span>
                      )}

                      <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                        {p.website && (
                          // Opens off-site, so it is marked as leaving and given
                          // noreferrer. This is where someone checks the things the
                          // app cannot know — age limits, tickets, tonight's line-up.
                          <a href={p.website} target="_blank" rel="noreferrer noopener"
                             style={{ fontSize: 12.5, color: "var(--amber)", fontWeight: 600 }}>
                            Their website ↗
                          </a>
                        )}
                        <span style={{ fontSize: 12, color: "var(--dim)" }}>Pinned on the map →</span>
                      </div>
                    </div>
                  ))}

                  {!!turn.reply.unverified?.length && (
                    <div style={{ background: "rgba(123,166,245,0.07)", border: "1px solid rgba(123,166,245,0.28)",
                                  borderRadius: 12, padding: "13px 15px", display: "flex", flexDirection: "column", gap: 7 }}>
                      <span className="label" style={{ color: "var(--dusk)" }}>What it couldn&rsquo;t check</span>
                      {turn.reply.unverified.map((u, i) => (
                        <span key={i} style={{ fontSize: 13, lineHeight: 1.55, color: "#BFCBE0" }}>· {u}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {turn.error && (
                <div className="error">
                  <div>{turn.error}</div>
                  {turn.hint && (
                    <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.5, opacity: 0.85 }}>
                      {turn.hint}
                    </div>
                  )}
                </div>
              )}

              {!turn.reply && !turn.error && busy && (
                <div style={{ fontSize: 13.5, color: "var(--muted)" }}>Working through it…</div>
              )}
            </div>
          ))}

          {stopped && !busy && (
            <div style={{ fontSize: 13.5, color: "var(--dim)", marginBottom: 20 }}>
              Stopped. Ask something else whenever you&rsquo;re ready.
            </div>
          )}
        </div>

        {/* composer */}
        <div style={{ borderTop: "1px solid var(--line)", padding: "14px 24px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          <textarea
            className="input"
            rows={2}
            value={text}
            onChange={(e) => store.setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask(); }}
            placeholder={turns.length ? "Ask a follow-up…" : "Tell me what kind of evening you want…"}
            readOnly={busy}
            aria-busy={busy}
            style={{ resize: "none", lineHeight: 1.55, fontSize: 14.5,
                     opacity: busy ? 0.6 : 1, cursor: busy ? "not-allowed" : "text" }}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
            {busy ? (
              <>
                <button className="btn btn-ghost" onClick={store.stop} style={{ fontSize: 14 }}>Stop</button>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Working… you can stop any time.</span>
              </>
            ) : (
              <>
                <button className="btn btn-primary" onClick={() => ask()} disabled={text.trim().length < 3} style={{ fontSize: 14.5 }}>
                  {turns.length ? "Send" : "Ask"}
                </button>
                <button className="chip" onClick={useMyLocation} disabled={locating} style={{ fontSize: 13 }}>
                  {locating ? "Finding you…" : `Near ${where.label}`}
                </button>
                {turns.length > 0 && (
                  <button className="chip" onClick={store.reset} style={{ fontSize: 13 }}>New conversation</button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* map */}
      <div className="ws-map" style={{ flex: 1, minWidth: 0 }}>
        <MapView places={places} picks={[]} agentPlaces={agentPlaces} />
      </div>
    </div>
  );
}
