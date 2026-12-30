/**
 * Is the API key valid, and which models can it use?
 *
 * Run:  node --env-file=.env scripts/check-key.mjs
 *
 * Prints the key's length and last four characters only — never the key.
 * Use this before capture-demos or eval, which take minutes to fail.
 */
const key = process.env.ANTHROPIC_API_KEY;

if (!key) {
  console.log("No ANTHROPIC_API_KEY found in .env.");
  process.exit(1);
}

console.log(`Key loaded: ${key.length} characters, ending "${key.slice(-4)}"`);
console.log("Asking Anthropic whether it is valid...\n");

try {
  const res = await fetch("https://api.anthropic.com/v1/models?limit=20", {
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
  });

  if (res.ok) {
    const body = await res.json();
    console.log("THE KEY WORKS.\n");
    console.log("Models this key can use:");
    for (const m of body.data ?? []) console.log("  " + m.id);
    const wanted = process.env.ANTHROPIC_MODEL;
    const has = (body.data ?? []).some((m) => m.id === wanted);
    console.log(`\nANTHROPIC_MODEL is "${wanted}" — ${has ? "available." : "NOT in the list above. Change it in .env to one that is."}`);
  } else {
    const body = await res.json().catch(() => ({}));
    console.log(`REJECTED — HTTP ${res.status}`);
    console.log("type:   ", body?.error?.type);
    console.log("message:", body?.error?.message);
    if (res.status === 401) {
      console.log("\n401 means the key is wrong, revoked, or deleted.");
      console.log("Check console.anthropic.com -> API Keys and make a fresh one.");
    }
    if (res.status === 400 || res.status === 402) {
      console.log("\nThis often means the credit balance is empty. Check Billing.");
    }
  }
} catch (e) {
  console.log("Could not reach api.anthropic.com:", e.message);
  console.log("Check your internet connection, VPN, or firewall.");
}
