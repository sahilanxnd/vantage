import { NextResponse } from "next/server";
import { runAgent } from "@/lib/agent/run";
import { currentUser } from "@/lib/session";
import { consume, DAILY_LIMIT } from "@/lib/rateLimit";

export const maxDuration = 120;

/**
 * Turn whatever went wrong into something a visitor can act on.
 *
 * The rule this project keeps coming back to: a failure that returns
 * successfully is worse than a crash. The same applies here — "no results"
 * and "the data provider was down" look identical to someone reading the
 * screen unless we say which one happened.
 */
function explain(message: string): { status: number; error: string; hint?: string } {
  const m = message.toLowerCase();

  if (m.includes("overpass") || m.includes("fetch failed") || m.includes("econnreset")) {
    return {
      status: 503,
      error: "The map data service didn't answer.",
      hint: "Vantage reads places from OpenStreetMap, which is run by volunteers and is sometimes busy. Nothing is wrong with your question — try it again in a minute.",
    };
  }
  if (m.includes("unknown kind")) {
    return {
      status: 400,
      error: "The agent asked for a kind of place Vantage doesn't know yet.",
      hint: "Try describing it differently — \"a quiet cafe\" rather than a category name.",
    };
  }
  if (m.includes("ran out of steps") || m.includes("without calling present_results")) {
    return {
      status: 500,
      error: "The agent gave up before it finished.",
      hint: "This usually means the question had more parts than it could chain together. Try asking for one or two things rather than four.",
    };
  }
  if (m.includes("rate") && m.includes("limit")) {
    return {
      status: 429,
      error: "The model provider is rate-limiting this site right now.",
      hint: "Give it a minute and try again.",
    };
  }
  return { status: 500, error: "Something broke on the way to an answer.", hint: message };
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { message, lat, lng, timezone, placeLabel, history } = body ?? {};

  if (typeof message !== "string" || message.trim().length < 3) {
    return NextResponse.json({ error: "Tell me what you're after." }, { status: 400 });
  }
  if (typeof lat !== "number" || typeof lng !== "number") {
    return NextResponse.json({ error: "I need a location to search around." }, { status: 400 });
  }

  // Demo mode costs nothing, so it isn't counted. Only a query that will
  // actually reach the model is charged against the visitor's day.
  const live = Boolean(process.env.ANTHROPIC_API_KEY);
  let remaining = DAILY_LIMIT;

  if (live) {
    const limit = await consume(req);
    remaining = limit.remaining;
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `You've used all ${limit.limit} questions for today.`,
          hint: "This is a personal project and every question costs me a few cents, so there's a daily cap per visitor. The examples on this page still work, and the count resets at midnight UTC.",
          rateLimited: true,
        },
        { status: 429 }
      );
    }
  }

  const user = await currentUser();
  let prefs: Record<string, string[]> | undefined;
  try {
    prefs = user?.prefs ? JSON.parse(user.prefs) : undefined;
  } catch {
    prefs = undefined;
  }

  try {
    const result = await runAgent({
      message: message.trim().slice(0, 2000),
      lat,
      lng,
      timezone: typeof timezone === "string" ? timezone : undefined,
      placeLabel: typeof placeLabel === "string" ? placeLabel : undefined,
      prefs,
      // Cap the replayed history: every earlier turn is re-sent on every
      // request, so an unbounded conversation gets slower and costlier
      // with each message.
      history: Array.isArray(history) ? history.slice(-6) : undefined,
    });
    return NextResponse.json({ ...result, remaining: live ? remaining : undefined });
  } catch (e) {
    const raw = e instanceof Error ? e.message : "The agent failed.";
    console.error("agent:", raw);
    const { status, error, hint } = explain(raw);
    return NextResponse.json({ error, hint }, { status });
  }
}
