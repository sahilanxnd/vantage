/**
 * Ground truth for the place search. Run from the project root:
 *     npx tsx scripts/overpass-test.ts
 * It hits every provider from THIS machine with the exact request the app
 * makes, and prints the real status and body of each. No guessing.
 */
const LAT = 37.7749;
const LNG = -122.4194;

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
];

const HEADERS = {
  "Content-Type": "application/x-www-form-urlencoded",
  Accept: "application/json",
  "User-Agent": "vantage/0.1 (student project)",
};

const small = `[out:json][timeout:60];(nwr["amenity"="bar"](around:3000,${LAT},${LNG}););out center 20;`;
const big = `[out:json][timeout:60];(nwr["amenity"="bar"](around:40233,${LAT},${LNG});nwr["amenity"="pub"](around:40233,${LAT},${LNG}););out center 80;`;

async function tryOverpass(url: string, query: string, label: string) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: HEADERS,
      body: "data=" + encodeURIComponent(query),
      signal: AbortSignal.timeout(70000),
    });
    const text = await res.text();
    const ms = Date.now() - t0;

    if (!res.ok) {
      const clean = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      console.log(`  ${label}  HTTP ${res.status} ${res.statusText}  (${ms}ms)`);
      console.log(`         ${clean.slice(0, 180)}`);
      return;
    }
    const data = JSON.parse(text);
    if (data.remark) {
      console.log(`  ${label}  200 but REMARK (${ms}ms): ${String(data.remark).slice(0, 160)}`);
      return;
    }
    const named = (data.elements ?? []).filter((e: any) => e.tags?.name);
    console.log(`  ${label}  OK (${ms}ms) — ${data.elements?.length ?? 0} elements, ${named.length} named`);
    if (named[0]) console.log(`         e.g. ${named[0].tags.name}`);
  } catch (e) {
    console.log(`  ${label}  THREW (${Date.now() - t0}ms): ${e instanceof Error ? e.message : e}`);
  }
}

async function tryNominatim() {
  const d = 0.35;
  const url =
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=20&bounded=1` +
    `&viewbox=${LNG - d},${LAT + d},${LNG + d},${LAT - d}&q=bar`;
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "vantage/0.1 (student project)" },
      signal: AbortSignal.timeout(30000),
    });
    const text = await res.text();
    if (!res.ok) {
      console.log(`  nominatim  HTTP ${res.status} — ${text.slice(0, 140)}`);
      return;
    }
    const rows = JSON.parse(text);
    console.log(`  nominatim  OK (${Date.now() - t0}ms) — ${rows.length} results`);
    if (rows[0]) console.log(`         e.g. ${rows[0].name || rows[0].display_name?.split(",")[0]}`);
  } catch (e) {
    console.log(`  nominatim  THREW: ${e instanceof Error ? e.message : e}`);
  }
}

async function main() {
  console.log("\nA) small query (3 km, bars only) — is the service reachable at all?");
  for (const u of OVERPASS) await tryOverpass(u, small, new URL(u).host.padEnd(24));

  console.log("\nB) the real query (25 mi, bar+pub) — is it too expensive?");
  for (const u of OVERPASS) await tryOverpass(u, big, new URL(u).host.padEnd(24));

  console.log("\nC) Nominatim — a different service entirely");
  await tryNominatim();
  console.log("");
}

main();
