import { NextResponse } from "next/server";
import { createUser, findUserByEmail } from "@/lib/queries";
import { hashPassword, validateCredentials } from "@/lib/auth";
import { createSession } from "@/lib/session";

export async function POST(req: Request) {
  const { email, password, name } = await req.json().catch(() => ({}));

  const problem = validateCredentials(email, password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const existing = await findUserByEmail(email);
  if (existing) {
    return NextResponse.json({ error: "That email already has an account." }, { status: 409 });
  }

  const user = await createUser(
    email,
    await hashPassword(password),
    typeof name === "string" && name.trim() ? name.trim() : null
  );

  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
