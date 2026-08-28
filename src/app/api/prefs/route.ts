import { NextResponse } from "next/server";
import { setPrefs } from "@/lib/queries";
import { currentUser } from "@/lib/session";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const prefs = await req.json().catch(() => null);
  if (!prefs || typeof prefs !== "object") {
    return NextResponse.json({ error: "Bad preferences payload." }, { status: 400 });
  }

  await setPrefs(user.id, prefs);
  return NextResponse.json({ ok: true });
}
