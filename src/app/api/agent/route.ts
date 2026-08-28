import { NextResponse } from "next/server";
import { runAgent } from "@/lib/agent/run";
import { currentUser } from "@/lib/session";

export const maxDuration = 120;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { message, lat, lng, timezone, placeLabel } = body ?? {};

  if (typeof message !== "string" || message.trim().length < 3) {
    return NextResponse.json({ error: "Tell me what you're after." }, { status: 400 });
  }
  if (typeof lat !== "number" || typeof lng !== "number") {
    return NextResponse.json({ error: "I need a location to search around." }, { status: 400 });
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
    });
    return NextResponse.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "The agent failed.";
    console.error("agent:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
