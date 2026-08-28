import { NextResponse } from "next/server";
import { removeSaved, upsertSaved } from "@/lib/queries";
import { currentUser } from "@/lib/session";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { placeId, status } = await req.json().catch(() => ({}));
  if (typeof placeId !== "string") {
    return NextResponse.json({ error: "placeId is required." }, { status: 400 });
  }

  const next = ["to_try", "been", "not_for_me"].includes(status) ? status : "to_try";

  const status_ = await upsertSaved(user.id, placeId, next);

  return NextResponse.json({ ok: true, status: status_ });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { placeId } = await req.json().catch(() => ({}));
  if (typeof placeId !== "string") {
    return NextResponse.json({ error: "placeId is required." }, { status: 400 });
  }

  await removeSaved(user.id, placeId);
  return NextResponse.json({ ok: true });
}
