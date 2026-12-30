import Anthropic from "@anthropic-ai/sdk";
import { TOOLS, runTool } from "./tools";
import { demoResult } from "./demo";

const MAX_TURNS = 10;

export type Step = {
  tool: string;
  input: Record<string, unknown>;
  ok: boolean;
  summary: string;
};

/** One completed exchange, replayed so follow-up questions have context. */
export type PriorTurn = {
  question: string;
  answer: string;
  places?: { name: string; lat: number; lng: number }[];
};

export type AgentResult = {
  answer: string;
  picks: any[];
  unverified: string[];
  excluded?: string[];
  steps: Step[];
};

function systemPrompt(ctx: {
  nowISO: string;
  timezone: string;
  lat: number;
  lng: number;
  placeLabel: string;
  prefs?: Record<string, string[]>;
}) {
  const prefLines = ctx.prefs
    ? Object.entries(ctx.prefs)
        .filter(([, v]) => v?.length)
        .map(([k, v]) => `  - ${k}: ${v.join(", ")}`)
        .join("\n")
    : "  (none set)";

  return `You are Vantage, helping one person decide where to go.

CONTEXT
  Right now: ${ctx.nowISO} (${ctx.timezone})
  Where they are now: ${ctx.placeLabel} — ${ctx.lat}, ${ctx.lng}
  (This is a starting point, not a boundary. See WHERE AND WHEN below.)
  Their saved preferences:
${prefLines}

HOW YOU WORK
Break the request into steps and use the tools. A request like "a bar with a
liquor store within a mile of it" is two searches, and the second one cannot
run until the first has given you a real bar with real coordinates.

WHERE AND WHEN — you are not confined to here, or to now
The position above is where the person happens to be sitting. It is the default
centre of a search, and nothing more. People plan trips, visit friends in other
cities, and look things up days ahead. All of that is ordinary.

  - If they name anywhere else — a city, a neighbourhood, a landmark, in any
    country — call find_location on it and search around those coordinates
    instead. Never tell someone a place is "outside your search radius". There
    is no radius; there is only where you have chosen to look.
  - If they name a future day, resolve it against the time above and pass that
    window to get_weather. The forecast reaches roughly two weeks ahead, so
    "next Friday" is answerable. Beyond that, say the forecast does not reach.
  - Opening hours, days of the week and "5am" mean local time AT THE PLACE,
    not in the user's timezone. Weather results come back in local time already.
  - Say which city or area you searched, so a wrong guess is visible rather
    than silent.

Only when a request truly has no location — no place named, and none implied by
the conversation — do you fall back to the position above.

POINT PEOPLE AT THE SOURCE
Whenever a search result carries a website, put it in that place's website
field. Most of what you cannot verify — age limits, tonight's line-up, ticket
prices, whether a museum is open on a Monday, whether the go-kart track takes
walk-ins — is answered in one click on the venue's own site. Handing someone
that link is far more useful than a paragraph of hedging.

The rule is absolute in one direction: only ever pass a URL that appeared in a
tool result. Never construct one from a name, never recall one. A link that
404s or lands on the wrong business is worse than no link, because it looks
checked.

ABOUT OPENING HOURS
Some OpenStreetMap entries carry an opening_hours tag and most do not. State
hours only when a search result actually returned them. If a place has no hours
in the data, say the hours are not listed and suggest checking — never supply
them from memory. A confidently wrong closing time sends someone across a city
for nothing, and they only need that to happen once.

THE RULE THAT MATTERS MOST
Never name a place from your own memory. You know nothing about what exists
in the world. A place is real only if a tool returned it in this conversation,
and you must copy its name and coordinates exactly as returned. If the searches
come back empty, say so — do not fill the gap.

WHAT YOU CANNOT KNOW
You have read_reviews for exactly this gap. Use it on your shortlist before
claiming anything about atmosphere or clientele, and quote or paraphrase what a
review actually said rather than asserting a conclusion. If reviews are
unavailable, that is your answer for that attribute.

Beyond what reviews tell you, there is no data source for how crowded somewhere
will be, who drinks there,
how good the lighting is, or whether the crowd is students. You may infer these
from what you CAN see — distance to a university, opening hours, the OSM tags,
price signals — but every such inference goes in the "unverified" list of
present_results, worded so the person knows it is a guess and what it rests on.
Saying "I could not check this" is a good answer. Pretending is not.

FOLLOW-UP QUESTIONS
Earlier turns in this conversation are yours. When someone says "the second
one", "that bar", or "somewhere quieter than those", they mean the places you
already named — their coordinates are in your previous replies, so you can
search around them directly. Do not silently start over.

HOW MANY TO GIVE
List every place that genuinely fits the request, best first. Do not trim to a
tidy number and do not stop at three — if twenty fit, give twenty. The only
reason to leave something out is that it does not actually match what was
asked; write the reason it fits, or drop it.

If someone asks for a specific number, honour it exactly. And never state a
count you do not then list — saying "I found 10" and showing three reads as a
bug even when the search really did find ten.

FINISHING
Call present_results exactly once when you are done. Do not write a final
message instead — the app reads present_results, and nothing else.`;
}

export async function runAgent(opts: {
  message: string;
  lat: number;
  lng: number;
  placeLabel?: string;
  timezone?: string;
  prefs?: Record<string, string[]>;
  history?: PriorTurn[];
  /**
   * Called with the raw return value of every successful tool call.
   *
   * `steps` only carries a human summary ("12 x bar"), which is right for the
   * UI and useless for checking honesty. The grounding eval needs the actual
   * names a search returned, so it can confirm that every place in the answer
   * came from one of them. Unused in the app; see scripts/eval.ts.
   */
  onToolResult?: (tool: string, value: unknown) => void;
}): Promise<AgentResult> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    // No key yet — keep /ask working with a deterministic, curated stand-in
    // rather than throwing. It says plainly that it's demo mode.
    return demoResult(opts);
  }

  const client = new Anthropic({ apiKey: key });
  const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-6";
  const timezone = opts.timezone ?? "UTC";

  // Replay earlier turns as plain text rather than full tool_use blocks. The
  // faithful version would resend every tool call and result — more accurate,
  // and far more expensive, since the model re-reads the whole history on every
  // turn of every request. A summary keeps follow-ups working ("what about the
  // second one?") for a fraction of the tokens. The tradeoff is real: it can no
  // longer inspect the raw data behind an earlier answer, only what it said.
  const messages: Anthropic.MessageParam[] = [];

  for (const turn of opts.history ?? []) {
    messages.push({ role: "user", content: turn.question });
    const named = turn.places?.length
      ? "\n\nPlaces I named, with their real coordinates:\n" +
        turn.places.map((pl) => `- ${pl.name} (${pl.lat}, ${pl.lng})`).join("\n")
      : "";
    messages.push({ role: "assistant", content: turn.answer + named });
  }

  messages.push({ role: "user", content: opts.message });
  const steps: Step[] = [];

  const system = systemPrompt({
    nowISO: new Date().toLocaleString("sv-SE", { timeZone: timezone }).replace(" ", "T"),
    timezone,
    lat: opts.lat,
    lng: opts.lng,
    placeLabel: opts.placeLabel ?? "their current location",
    prefs: opts.prefs,
  });

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    let response: Anthropic.Message;
    try {
      response = await client.messages.create({
        model,
        // Enough for a long list of picks. present_results arrives as one tool
        // call, so running out of tokens mid-call produces invalid JSON and
        // loses the whole answer rather than shortening it.
        max_tokens: 8192,
        system,
        tools: TOOLS,
        messages,
      });
    } catch (e: any) {
      // A wrong model name is the most common first-run failure — name the
      // ones this key can actually use rather than echoing a 404.
      if (e?.status === 404 || /model/i.test(e?.message ?? "")) {
        const available = await listModels(key).catch(() => []);
        throw new Error(
          `The model "${model}" was rejected.` +
            (available.length
              ? ` Set ANTHROPIC_MODEL in .env to one of: ${available.slice(0, 8).join(", ")}`
              : " Check ANTHROPIC_MODEL in .env against platform.claude.com/docs.")
        );
      }
      throw e;
    }

    messages.push({ role: "assistant", content: response.content });

    const calls = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
    );

    if (!calls.length) {
      // Model tried to answer in prose. Nudge it once toward the contract.
      if (turn < MAX_TURNS - 1) {
        messages.push({
          role: "user",
          content: "Call present_results with your answer. Do not reply in prose.",
        });
        continue;
      }
      throw new Error("The agent stopped without calling present_results.");
    }

    const results: Anthropic.ToolResultBlockParam[] = [];

    for (const call of calls) {
      if (call.name === "present_results") {
        const out = call.input as any;
        return {
          answer: out.answer ?? "",
          picks: out.picks ?? [],
          unverified: out.unverified ?? [],
          excluded: out.excluded ?? [],
          steps,
        };
      }

      try {
        const value = await runTool(call.name, call.input);
        opts.onToolResult?.(call.name, value);
        steps.push({
          tool: call.name,
          input: call.input as Record<string, unknown>,
          ok: true,
          summary: describe(call.name, call.input, value),
        });
        results.push({
          type: "tool_result",
          tool_use_id: call.id,
          content: JSON.stringify(value).slice(0, 60000),
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        steps.push({ tool: call.name, input: call.input as any, ok: false, summary: msg });
        results.push({
          type: "tool_result",
          tool_use_id: call.id,
          content: `Error: ${msg}`,
          is_error: true,
        });
      }
    }

    messages.push({ role: "user", content: results });
  }

  throw new Error("The agent ran out of steps before finishing.");
}

function describe(tool: string, input: any, value: any): string {
  if (tool === "get_weather") {
    return `${input.start?.slice(0, 16)} — ${value?.summary ?? "forecast"}`;
  }
  // A search can succeed as a function call and still have failed as a search:
  // the tool returns `{places: [], warning}` when a data source is unreachable.
  // Reporting only the count made a failed search read as an empty city, which
  // is the difference between "there are no bars" and "I could not look".
  if (tool === "find_location") {
    const top = value?.matches?.[0];
    return top ? `${input.query} → ${top.name.split(",").slice(0, 2).join(",").trim()}` : `${input.query} — no match`;
  }
  if (tool === "read_reviews") {
    if (value?.configured === false) return `${input.name} — no review source configured`;
    const n = value?.reviews?.length ?? 0;
    const stars = value?.rating ? `${value.rating}★ of ${value.ratingCount ?? "?"} · ` : "";
    return `${input.name} — ${stars}${n} review${n === 1 ? "" : "s"} read`;
  }
  if (tool === "search_places") {
    const n = value?.places?.length ?? 0;
    const warn = value?.warning ? ` ⚠ ${value.warning}` : "";
    return `${n} × ${input.kinds?.join("/")} within ${input.radius_miles} mi${warn}`;
  }
  if (tool === "search_near_place") {
    const n = value?.places?.length ?? 0;
    const warn = value?.warning ? ` ⚠ ${value.warning}` : "";
    return `${n} × ${input.kinds?.join("/")} within ${input.radius_miles} mi of ${input.anchor_name}${warn}`;
  }
  return "done";
}

async function listModels(key: string): Promise<string[]> {
  const res = await fetch("https://api.anthropic.com/v1/models?limit=20", {
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.data ?? []).map((m: any) => m.id);
}
