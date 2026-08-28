"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const LABEL: Record<string, string> = {
  to_try: "Saved — want to try",
  been: "Been here",
  not_for_me: "Not for me",
};

export default function SaveButton({
  placeId,
  initial,
  signedIn,
}: {
  placeId: string;
  initial: string | null;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(initial);
  const [busy, setBusy] = useState(false);

  async function set(next: string) {
    if (!signedIn) {
      router.push("/login");
      return;
    }
    setBusy(true);
    if (status === next) {
      await fetch("/api/saved", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId }),
      });
      setStatus(null);
    } else {
      await fetch("/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, status: next }),
      });
      setStatus(next);
    }
    setBusy(false);
    router.refresh();
  }

  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {(["to_try", "been", "not_for_me"] as const).map((s) => (
        <button key={s} type="button" className="chip" data-on={status === s}
                disabled={busy} onClick={() => set(s)}>
          {LABEL[s]}
        </button>
      ))}
    </div>
  );
}
