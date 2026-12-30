import { NextResponse } from "next/server";
import demos from "@/data/demos.json";

/**
 * Serves a recorded agent run.
 *
 * The three example questions on /ask are answered from here rather than by
 * calling the model: instant, free, and identical for every visitor. Anything
 * not recorded returns 404 and the caller falls through to the live agent.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q");
  if (!q) return NextResponse.json({ error: "No question given." }, { status: 400 });

  const answers = (demos as { answers?: Record<string, unknown> }).answers ?? {};
  const hit = answers[q];
  if (!hit) return NextResponse.json({ error: "Not recorded." }, { status: 404 });

  return NextResponse.json({ ...(hit as object), demo: true }, {
    // These change only when the recording is re-run and redeployed.
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
  });
}
