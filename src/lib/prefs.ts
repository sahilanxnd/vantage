export type PrefGroup = {
  key: string;
  label: string;
  options: string[];
  /**
   * Options meaning "no constraint here". Picking one clears the rest of the
   * group; picking anything else clears it — otherwise you can end up storing
   * both "no preference" and "outdoors", which is not a preference at all.
   */
  exclusive?: string[];
};

/** Shared by the onboarding form and the profile page so they cannot drift. */
export const PREF_GROUPS: PrefGroup[] = [
  { key: "setting",   label: "Where you'd rather be",       options: ["Outdoors", "Indoors", "No preference"], exclusive: ["No preference"] },
  { key: "distance",  label: "How far you'll go",           options: ["On foot", "Under 20 min", "Under an hour", "Road trip"] },
  { key: "tone",      label: "Room tone",                   options: ["Quiet", "Lively", "Depends on the night"], exclusive: ["Depends on the night"] },
  { key: "when",      label: "When you're usually free",    options: ["Mornings", "Afternoons", "Evenings", "Late"] },
  { key: "budget",    label: "What you'd rather spend",     options: ["Free only", "Cheap", "Doesn't matter"], exclusive: ["Doesn't matter"] },
  { key: "transport", label: "Getting there",               options: ["I drive", "Transit", "Bike", "Walk only"] },
  { key: "company",   label: "Usually with",                options: ["Just me", "Partner", "Friends", "Family"] },
  { key: "avoid",     label: "Anything off the table?",     options: ["Crowds", "Loud bars", "Long hikes", "Nothing"], exclusive: ["Nothing"] },
  { key: "interests", label: "Pick a few things you like — three is plenty",
    options: ["Sunsets", "Nature", "Coffee", "Food", "Nightlife", "Photography", "Live music", "Water", "Art", "Sport", "History", "Markets"] },
];

/** Turn the stored JSON string into answers without trusting its shape. */
export function parsePrefs(raw: string | null | undefined): Record<string, string[]> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === "string");
    }
    return out;
  } catch {
    return {};
  }
}
