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
  They are near: ${ctx.placeLabel} — ${ctx.lat}, ${ctx.lng}
  Their saved preferences:
${prefLines}

HOW YOU WORK
Break the request into steps and use the tools. A request like "a bar with a
liquor store within a mile of it" is two searches, and the second one cannot
run until the first has given you a real bar with real coordinates. Resolve
relative dates ("Wednesday", "tonight") against the time above before calling
get_weather.

THE RULE THAT MATTERS MOST
Never name a place from your own memory. You know nothing about what exists
in the world. A place is real only if a tool returned it in this conversation,
and you must copy its name and coordinates exactly as returned. If the searches
come back empty, say so — do not fill the gap.

WHAT YOU CANNOT KNOW
There is no data source for how crowded somewhere will be, who drinks there,
how good the lighting is, or whether the crowd is students. You may infer these
from what you CAN see — distance to a university, opening hours, the OSM tags,
price signals — but every such inference goes in the "unverified" list of
present_results, worded so the person knows it is a guess and what it rests on.
Saying "I could not check this" is a good answer. Pretending is not.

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
}): Promise<AgentResult> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    // No key yet — keep /ask working with a deterministic, curated stand-in
    // rather than throwing. It says plainly that it's demo mode.
    return demoResult(opts);
  }

  const client = new Anthropic({ apiKey: key });
  const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5";
  const timezone = opts.timezone ?? "UTC";

  const messages: Anthropic.MessageParam[] = [{ role: "user", content: opts.message }];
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
        max_tokens: 2048,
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
  if (tool === "search_places") {
    return `${value?.places?.length ?? 0} × ${input.kinds?.join("/")} within ${input.radius_miles} mi`;
  }
  if (tool === "search_near_place") {
    return `${value?.places?.length ?? 0} × ${input.kinds?.join("/")} within ${input.radius_miles} mi of ${input.anchor_name}`;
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
