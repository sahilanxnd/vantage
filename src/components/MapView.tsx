"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import maplibregl, { Map as MLMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";

export type MapPlace = {
  id: string; slug: string; name: string; city: string; kind: string;
  lat: number; lng: number; elevation: number; blurb: string; note: string; tags: string;
};

/**
 * Free dark basemap. No API key. Change the whole look by pointing
 * NEXT_PUBLIC_MAP_STYLE at a different style URL — no code change.
 */
const STYLE =
  process.env.NEXT_PUBLIC_MAP_STYLE ||
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const OVERVIEW = { zoom: 11.4, pitch: 48, bearing: -18 };
const CLOSE = { zoom: 15.6, pitch: 66, bearing: -22 };

/**
 * 3D buildings. The basemap's vector tiles already carry real building
 * footprints with a render_height, so we extrude them. They stay invisible
 * until you zoom past ~14, then rise to full height by ~15.2 — a flat city from
 * far out, a 3D skyline once you're in close (which is where the pin fly-in
 * leaves you). Dark warm tones; taller buildings read a touch lighter.
 */
function add3DBuildings(m: MLMap) {
  if (m.getLayer("3d-buildings") || !m.getSource("carto")) return;
  // Slip the extrusions just under the first text label so street and place
  // names stay legible on top of the buildings.
  const firstSymbol = m.getStyle().layers?.find((l) => l.type === "symbol")?.id;
  m.addLayer(
    {
      id: "3d-buildings",
      source: "carto",
      "source-layer": "building",
      type: "fill-extrusion",
      minzoom: 14,
      filter: ["!=", ["get", "hide_3d"], true],
      paint: {
        "fill-extrusion-color": [
          "interpolate", ["linear"], ["coalesce", ["get", "render_height"], 3],
          0, "#26221B", 30, "#332C22", 90, "#42392C", 200, "#51462F",
        ],
        // Grow from flat to full height across the zoom-in, so they "rise".
        "fill-extrusion-height": [
          "interpolate", ["linear"], ["zoom"],
          14, 0, 15.2, ["coalesce", ["get", "render_height"], 3],
        ],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.82,
      },
    },
    firstSymbol
  );
}

function pinElement(highlight: boolean) {
  // MapLibre owns `el.style.transform` — it writes the translate() that places
  // this marker on the map, and rewrites it on every pan/zoom. So the hover
  // animation must live on an INNER element. Scaling `el` itself wipes out that
  // translate and the pin snaps to the map's top-left corner (0,0) — that was
  // the "pin runs to the top left on hover" bug.
  const el = document.createElement("div");
  el.style.cursor = "pointer";

  const inner = document.createElement("div");
  inner.style.transformOrigin = "bottom center";
  inner.style.transition = "transform .2s ease";
  const hi = highlight ? "#F7C07E" : "#CFC5B4";
  const mid = highlight ? "#F0A24B" : "#A99C8A";
  const lo = highlight ? "#B4701F" : "#6E6455";
  const size = highlight ? 46 : 32;
  const gid = `p${Math.random().toString(36).slice(2, 9)}`;
  inner.innerHTML = `
    <svg width="${size * 0.62}" height="${size}" viewBox="0 0 40 64" style="display:block;filter:drop-shadow(0 6px 8px rgba(0,0,0,.55))">
      <defs><radialGradient id="${gid}" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stop-color="${hi}"/><stop offset="58%" stop-color="${mid}"/>
        <stop offset="100%" stop-color="${lo}"/></radialGradient></defs>
      <path d="M20 24 L26 62" stroke="${lo}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
      <circle cx="20" cy="18" r="13.5" fill="url(#${gid})"/>
      <circle cx="15" cy="13" r="3.6" fill="#fff" opacity="0.32"/>
    </svg>`;
  el.appendChild(inner);

  el.addEventListener("mouseenter", () => (inner.style.transform = "scale(1.16)"));
  el.addEventListener("mouseleave", () => (inner.style.transform = "scale(1)"));
  return el;
}

export default function MapView({
  places,
  picks,
  agentPlaces = [],
}: {
  /** Results handed over from /ask — real places that aren't in our database. */
  places: MapPlace[];
  /** slugs of tonight's three — these get the amber pins */
  picks: string[];
  agentPlaces?: MapPlace[];
}) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [selected, setSelected] = useState<MapPlace | null>(null);
  const [ready, setReady] = useState(false);
  const [basemapFailed, setBasemapFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);

  const centre: [number, number] = places.length
    ? [
        places.reduce((s, p) => s + p.lng, 0) / places.length,
        places.reduce((s, p) => s + p.lat, 0) / places.length,
      ]
    : [-122.44, 37.77];

  /**
   * Move the camera onto a place. easeTo — not flyTo — because these are short,
   * in-city hops: flyTo is built for long distances and arcs the camera OUT
   * (zooming away toward a map edge) before descending, which for a nearby pin
   * reads as "it ran off to the corner instead of zooming to the marker".
   * easeTo pans and zooms straight to the target, no arc.
   */
  const flyToPlace = useCallback((p: MapPlace) => {
    setSelected(p);
    map.current?.easeTo({
      center: [p.lng, p.lat],
      ...CLOSE,
      duration: 1400,
      essential: true,
    });
  }, []);

  const flyOut = useCallback(() => {
    setSelected(null);
    map.current?.easeTo({ center: centre, ...OVERVIEW, duration: 1100, essential: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centre[0], centre[1]]);

  useEffect(() => {
    if (!holder.current || map.current) return;

    const m = new maplibregl.Map({
      container: holder.current,
      style: STYLE,
      center: centre,
      zoom: OVERVIEW.zoom,
      pitch: OVERVIEW.pitch,
      bearing: OVERVIEW.bearing,
      maxPitch: 85,           // default is 60 — without this, CLOSE.pitch (66) is clamped
      attributionControl: { compact: true },
    });

    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

    // Pins are DOM overlays — they do not need the basemap. Mark ready as
    // soon as the map object exists so a slow or unreachable tile server
    // never leaves the page looking empty.
    m.on("error", (e) => {
      console.warn("map:", e?.error?.message ?? e);
      setBasemapFailed(true);
    });

    map.current = m;
    setReady(true);

    // MapLibre captures the container size once, at construction. If the
    // container later changes size — the window resizing, browser chrome
    // settling after load, a scrollbar appearing, or the map mounting before
    // layout is final — the projection keeps using the stale dimensions, and
    // markers and fly-to land offset toward a corner instead of on the point.
    // Resizing on load and on every container change keeps everything aligned.
    m.on("load", () => {
      m.resize();
      add3DBuildings(m);
    });
    const ro = new ResizeObserver(() => m.resize());
    ro.observe(holder.current);

    return () => {
      ro.disconnect();
      markers.current.forEach((mk) => mk.remove());
      markers.current = [];
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;

    markers.current.forEach((mk) => mk.remove());

    // Agent results first so they win on any coordinate collision.
    const all = [...agentPlaces, ...places];

    markers.current = all.map((p) => {
      const isAgentResult = agentPlaces.some((a) => a.id === p.id);
      const el = pinElement(isAgentResult || picks.includes(p.slug));
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        flyToPlace(p);
      });
      return new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([p.lng, p.lat])
        .addTo(m);
    });
  }, [places, picks, agentPlaces, ready, flyToPlace]);

  // Arriving from /ask with results: show the first one straight away rather
  // than making someone hunt for their own search on a map of everything.
  useEffect(() => {
    if (!ready || !agentPlaces.length) return;
    const t = setTimeout(() => flyToPlace(agentPlaces[0]), 600);
    return () => clearTimeout(t);
  }, [ready, agentPlaces, flyToPlace]);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocationNote("This browser will not share a location. Pick a city instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setLocationNote(null);
        map.current?.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 13, pitch: 55, duration: 2000, essential: true,
        });
      },
      () => {
        setLocating(false);
        setLocationNote("No location — showing San Francisco. You can search any city.");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "calc(100dvh - var(--nav-h))" }}>
      <div ref={holder} style={{ position: "absolute", inset: 0 }} />

      {/* controls float flat above the 3D map — they never tilt */}
      <div style={{ position: "absolute", left: 20, top: 20, display: "flex", gap: 10 }}>
        <button className="btn btn-primary" onClick={useMyLocation} disabled={locating}
                style={{ padding: "11px 20px", fontSize: 14 }}>
          {locating ? "Finding you…" : "Use my location"}
        </button>
        {selected && (
          <button className="btn btn-ghost" onClick={flyOut}
                  style={{ padding: "10px 18px", fontSize: 14, background: "rgba(20,17,14,0.82)", backdropFilter: "blur(12px)" }}>
            ← Back to all
          </button>
        )}
      </div>

      {basemapFailed && (
        <div style={{
          position: "absolute", left: 20, bottom: 20, maxWidth: 340,
          background: "rgba(20,17,14,0.9)", border: "1px solid var(--line-soft)",
          borderRadius: 12, padding: "11px 15px", fontSize: 12.5, color: "var(--dim)",
          backdropFilter: "blur(12px)",
        }}>
          Map tiles could not load — the pins and the flight still work.
        </div>
      )}

      {locationNote && (
        <div style={{
          position: "absolute", left: 20, top: 72, maxWidth: 320,
          background: "rgba(20,17,14,0.9)", border: "1px solid var(--line-soft)",
          borderRadius: 12, padding: "11px 15px", fontSize: 13, color: "var(--muted)",
          backdropFilter: "blur(12px)",
        }}>
          {locationNote}
        </div>
      )}

      {!selected && (
        <div style={{
          position: "absolute", left: "50%", bottom: 28, transform: "translateX(-50%)",
          background: "rgba(20,17,14,0.86)", border: "1px solid var(--line-soft)",
          borderRadius: 999, padding: "11px 22px", fontSize: 13.5, fontWeight: 600,
          backdropFilter: "blur(12px)", pointerEvents: "none",
        }}>
          Tap a pin to fly there
        </div>
      )}

      {/* detail panel — slides in when a pin is picked */}
      <div
        aria-hidden={!selected}
        style={{
          position: "absolute", right: 20, top: 20, width: 380, maxWidth: "calc(100% - 40px)",
          background: "rgba(20,17,14,0.9)", border: "1px solid var(--line-soft)",
          borderRadius: 20, padding: selected ? "22px 24px" : 0, backdropFilter: "blur(16px)",
          transform: selected ? "translateX(0)" : "translateX(24px)",
          opacity: selected ? 1 : 0,
          pointerEvents: selected ? "auto" : "none",
          transition: "opacity .28s ease .35s, transform .28s ease .35s",
          maxHeight: "calc(100% - 40px)", overflowY: "auto",
        }}
      >
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <span className="label">{selected.kind} · {selected.city}</span>
            <h2 className="serif" style={{ fontSize: 32, lineHeight: 1.06, margin: 0 }}>
              {selected.name}
            </h2>
            <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "#C9BCA8", margin: 0 }}>
              {selected.blurb}
            </p>
            {selected.note && (
              <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--dim)", margin: 0 }}>
                {selected.note}
              </p>
            )}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {selected.tags.split(",").filter(Boolean).map((t) => (
                <span key={t} style={{
                  background: "rgba(245,239,230,0.07)", color: "var(--muted)",
                  fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 7,
                }}>{t}</span>
              ))}
            </div>
            {selected.slug ? (
              <Link href={`/spot/${selected.slug}`} className="btn btn-primary"
                    style={{ marginTop: 4, fontSize: 14.5 }}>
                Open full details
              </Link>
            ) : (
              <span style={{ fontSize: 12.5, color: "var(--dim)", marginTop: 2 }}>
                From OpenStreetMap — not one of our curated places, so there is no
                detail page for it yet.
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
