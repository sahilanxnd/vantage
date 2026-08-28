import { NextResponse } from "next/server";
import { findUserByEmail } from "@/lib/queries";
import { verifyPassword } from "@/lib/auth";
import { createSession } from "@/lib/session";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));

  if (typeof email !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  const user = await findUserByEmail(email);

  // Same message either way — don't leak which emails have accounts.
  const bad = NextResponse.json({ error: "Email or password is wrong." }, { status: 401 });
  if (!user) return bad;
  if (!(await verifyPassword(password, user.passwordHash))) return bad;

  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
