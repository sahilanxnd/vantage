/**
 * The Ask conversation, owned outside React.
 *
 * Previously the request lived inside AskWorkspace. Navigating to Profile
 * unmounted that component, which aborted the fetch and discarded the state —
 * so leaving the page cancelled the very thing you were waiting for.
 *
 * A module-level store fixes that: the module stays loaded for the life of the
 * tab, so an in-flight request survives client-side navigation and keeps going
 * while you look at something else. Components subscribe and re-render; they no
 * longer own anything.
 *
 * The limit is honest: this is per-tab. A full page reload re-evaluates the
 * module and the in-flight request is lost, though the finished turns are
 * restored from sessionStorage. Surviving a reload would mean running the work
 * server-side and polling for it — a real feature, not a refactor.
 */

import { DEMO_QUESTIONS } from "@/data/demoQuestions";

export type Pick_ = {
  name: string; lat: number; lng: number; kind: string;
  distance_miles: number; why: string;
  website?: string; opening_hours?: string; phone?: string;
  nearby?: { name: string; kind: string; distance_miles: number }[];
};

export type Step = { tool: string; input: any; ok: boolean; summary: string };

export type AgentReply = {
  answer: string;
  picks: Pick_[];
  unverified: string[];
  excluded?: string[];
  steps: Step[];
};

export type Turn = {
  question: string;
  reply?: AgentReply;
  error?: string;
  /** The second line of an error: what it means and what to do next. */
  hint?: string;
  /** True when this answer was replayed from a recording, not asked live. */
  demo?: boolean;
};
export type Where = { lat: number; lng: number; label: string };

export type AskState = {
  turns: Turn[];
  where: Where;
  text: string;
  busy: boolean;
  stopped: boolean;
};

const SAVED = "vantage.ask.v1";

const EMPTY: AskState = {
  turns: [],
  where: { lat: 37.7749, lng: -122.4194, label: "San Francisco" },
  text: "",
  busy: false,
  stopped: false,
};

let state: AskState = EMPTY;
let hydrated = false;
let inFlight: AbortController | null = null;
const listeners = new Set<() => void>();

/* --------------------------------------------------------------- plumbing */

function emit() {
  for (const l of listeners) l();
}

function set(patch: Partial<AskState>) {
  // A new object every time: useSyncExternalStore compares by reference.
  state = { ...state, ...patch };
  persist();
  emit();
}

function persist() {
  try {
    // Only finished turns are worth keeping — an unanswered question restored
    // after a reload would sit there forever with nothing beneath it.
    sessionStorage.setItem(
      SAVED,
      JSON.stringify({
        turns: state.turns.filter((t) => t.reply || t.error).slice(-20),
        where: state.where,
        text: state.text,
      })
    );
  } catch {
    /* private mode or quota — the conversation still works, it just won't persist */
  }
}

/** Called once from the client, after mount, so SSR and hydration agree. */
export function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = sessionStorage.getItem(SAVED);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.turns)) return;
    state = {
      ...state,
      turns: saved.turns,
      where: saved.where ?? state.where,
      text: saved.text ?? "",
    };
    emit();
  } catch {
    /* unreadable — start fresh rather than crash */
  }
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getSnapshot = () => state;
export const getServerSnapshot = () => EMPTY;

/* ----------------------------------------------------------------- actions */

export const setText = (text: string) => set({ text });
export const setWhere = (where: Where) => set({ where });

export function stop() {
  inFlight?.abort();
  inFlight = null;
  set({ busy: false, stopped: true, turns: state.turns.filter((t) => t.reply || t.error) });
}

export function reset() {
  stop();
  try { sessionStorage.removeItem(SAVED); } catch { /* nothing to do */ }
  state = { ...EMPTY, where: state.where };
  emit();
}

export async function ask(message: string) {
  if (state.busy) return;
  const q = message.trim();
  if (q.length < 3) return;

  const controller = new AbortController();
  inFlight = controller;

  set({ turns: [...state.turns, { question: q }], text: "", busy: true, stopped: false });

  // Only completed exchanges are context; the one being asked isn't yet.
  const history = state.turns
    .filter((t) => t.reply)
    .map((t) => ({
      question: t.question,
      answer: t.reply!.answer,
      places: t.reply!.picks.map((p) => ({ name: p.name, lat: p.lat, lng: p.lng })),
    }));

  // The three example questions have recorded answers. Replaying one is
  // instant and costs nothing, which is the whole reason a stranger can try
  // this site without me paying for their curiosity. Anything else, or a
  // recording that was never made, falls through to the live agent below.
  if ((DEMO_QUESTIONS as readonly string[]).includes(q)) {
    try {
      const res = await fetch(`/api/demo?q=${encodeURIComponent(q)}`, { signal: controller.signal });
      if (res.ok) {
        const reply = await res.json();
        if (controller.signal.aborted) return;
        const turns = [...state.turns];
        const last = turns[turns.length - 1];
        if (last && !last.reply) { last.reply = reply; last.demo = true; }
        set({ turns, busy: false });
        inFlight = null;
        return;
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      // Recording unavailable — ask the model instead rather than fail.
    }
  }

  try {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: q,
        history,
        lat: state.where.lat,
        lng: state.where.lng,
        placeLabel: state.where.label,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (controller.signal.aborted) return;

    const turns = [...state.turns];
    const last = turns[turns.length - 1];
    if (last && !last.reply) {
      if (!res.ok) {
        last.error = body.error ?? "That didn't work.";
        last.hint = body.hint;
      } else {
        last.reply = body;
      }
    }
    set({ turns });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return;
    const turns = [...state.turns];
    const last = turns[turns.length - 1];
    if (last && !last.reply) {
      last.error = "Could not reach the server.";
      last.hint = "The request never arrived. Check your connection and try again.";
    }
    set({ turns });
  } finally {
    if (inFlight === controller) {
      inFlight = null;
      set({ busy: false });
    }
  }
}
