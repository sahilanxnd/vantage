import { redirect } from "next/navigation";

/** Saved places live on the profile now. Kept so existing links still work. */
export default function SavedPage() {
  redirect("/profile");
}
