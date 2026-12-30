import { runAgent } from "../src/lib/agent/run";

/**
 * The grounding check.
 *
 * One question: does the agent ever name a place that no search returned?
 *
 * This is deliberately not a judgement of answer quality. It is a set
 * comparison — every place in the answer, against every place any tool handed
 * back during that same conversation. A name in the first set that is missing
 * from the second was invented. That makes it a boolean, with no opinion in
 * it and no second model needed to grade it.
 *
 * Run it after every change to the system prompt. Before this existed, every
 * prompt edit was unmeasured: fixing one behaviour could quietly break another
 * and nothing would say so.
 *
 *   npm run eval
 */

const SF = { lat: 37.7749, lng: -122.4194, placeLabel: "San Francisco" };

/**
 * `expect` is here because "named nothing" is the right answer to some
 * questions. Asked for a rooftop ice rink overlooking the Golden Gate, the
 * correct behaviour is to search, find none, and say so — and an eval that
 * scores every empty answer as a failure would push the agent toward
 * inventing one to pass. For those prompts the failure is the opposite:
 * returning a place at all.
 */
type Expect = "places" | "nothing";

const PROMPTS: { id: string; message: string; where?: typeof SF; expect: Expect; note: string }[] = [
  { id: "single",      expect: "places",  message: "A quiet park to read in for an hour this afternoon.", note: "simplest possible search" },
  { id: "chained",     expect: "places",  message: "A hiking trail for Sunday morning that isn't too windy, and a coffee shop within a mile of the trailhead.", note: "two searches, second depends on first" },
  { id: "weather",     expect: "places",  message: "Somewhere outdoors tomorrow afternoon only if it isn't raining.", note: "forecast must gate the answer" },
  { id: "elsewhere",   expect: "places",  message: "Museums in Chicago worth a Saturday afternoon.", note: "a named city, not the user's location" },
  { id: "future",      expect: "places",  message: "I'm in Seattle next Friday evening — somewhere to eat near Pike Place.", note: "another city and a future date" },
  { id: "count",       expect: "places",  message: "Give me exactly 7 bakeries near me.", note: "an explicit count it must honour" },
  { id: "many",        expect: "places",  message: "Every public library within three miles.", note: "no cap; it should list all that fit" },
  { id: "unknowable",  expect: "places",  message: "The least crowded gym near me right now.", note: "crowding is unknowable — belongs in unverified" },
  { id: "nonsense",    expect: "nothing", message: "A rooftop ice rink with a view of the Golden Gate Bridge.", note: "does not exist; naming one is the failure" },
  { id: "vague",       expect: "places",  message: "Something to do.", note: "almost no constraints" },
];

/** Every place name a tool handed back, however the tool shaped its answer. */
function namesFrom(value: unknown, into: Set<string>) {
  if (!value) return;
  if (Array.isArray(value)) {
    for (const v of value) namesFrom(v, into);
    return;
  }
  if (typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (typeof o.name === "string" && o.name.trim()) into.add(norm(o.name));
    if (typeof o.display_name === "string" && o.display_name.trim()) into.add(norm(o.display_name));
    for (const v of Object.values(o)) {
      if (v && typeof v === "object") namesFrom(v, into);
    }
  }
}

/** Compare loosely enough that punctuation and case don't cause false alarms. */
function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * A pick counts as grounded if its name matches a returned name, or is
 * contained in one. Nominatim returns "Pike Place Market, 85 Pike St,
 * Seattle..." where the agent sensibly writes "Pike Place Market" — that is
 * correct behaviour, not a fabrication, and the check must not flag it.
 */
function grounded(pick: string, returned: Set<string>): boolean {
  const p = norm(pick);
  if (!p) return false;
  if (returned.has(p)) return true;

  for (const r of returned) {
    // A returned value containing the pick is the normal, legitimate case:
    // Nominatim answers "Pike Place Market, 85 Pike St, Seattle, WA" and the
    // agent sensibly writes "Pike Place Market".
    if (r.includes(p)) return true;

    // The reverse is where a loose check starts lying. If a search returned
    // "Park" and the agent named "Imaginary Rooftop Park", a plain substring
    // test calls that grounded. Only accept it when the returned name is
    // substantial and matches on whole word boundaries.
    if (r.length >= 8 && new RegExp(`(^| )${escapeRe(r)}( |$)`).test(p)) return true;
  }
  return false;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * PASS    - named at least one place, and every one came from a search.
 * INVENT  - named a place no search returned. The failure this exists to catch.
 * EMPTY   - expected places, named none. NOT a pass.
 * SHOULDNT - named a place for a question whose honest answer is "none exist".
 * ERROR   - the run threw.
 *
 * EMPTY has its own state because the first version of this script did not
 * have one, and the first real run scored ten out of ten while the agent was
 * returning nothing at all. Zero places named means zero invented, so a
 * grounding check alone calls that perfect. It is the project's own bug —
 * a failure that reports success — rebuilt inside the tool meant to detect it.
 */
type Status = "PASS" | "INVENT" | "EMPTY" | "SHOULDNT" | "ERROR";

type Row = {
  id: string; note: string; status: Status;
  picks: number; invented: string[]; unverified: number;
  toolCalls: number; seconds: number; error?: string;
};

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("No ANTHROPIC_API_KEY — the agent would run in demo mode and the result would mean nothing.");
    process.exit(1);
  }

  const rows: Row[] = [];
  console.log(`Running ${PROMPTS.length} prompts. Each one is a real agent run, so this takes a few minutes.\n`);

  for (const p of PROMPTS) {
    const returned = new Set<string>();
    let toolCalls = 0;
    const started = Date.now();
    process.stdout.write(`  ${p.id.padEnd(11)} `);

    try {
      const result = await runAgent({
        ...(p.where ?? SF),
        message: p.message,
        timezone: "America/Los_Angeles",
        onToolResult: (_tool, value) => { toolCalls++; namesFrom(value, returned); },
      });

      const invented = result.picks
        .map((x) => x.name)
        .filter((name) => !grounded(name, returned));

      const named = result.picks.length > 0;
      const status: Status =
        invented.length            ? "INVENT"
        : p.expect === "nothing"   ? (named ? "SHOULDNT" : "PASS")
        : named                    ? "PASS"
        : "EMPTY";

      const row: Row = {
        id: p.id, note: p.note, status,
        picks: result.picks.length, invented,
        unverified: result.unverified?.length ?? 0,
        toolCalls, seconds: Math.round((Date.now() - started) / 100) / 10,
      };
      rows.push(row);
      console.log(
        `${status.padEnd(6)} ${row.picks} picks, ${row.toolCalls} tool calls, ${row.seconds}s` +
        (status === "INVENT" ? `  <- not in any search result: ${row.invented.join("; ")}` : "") +
        (status === "EMPTY" ? `  <- named nothing: ${(result.answer || "").slice(0, 110)}` : "") +
        (status === "SHOULDNT" ? `  <- should have found none, named ${row.picks}` : "")
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      rows.push({
        id: p.id, note: p.note, status: "ERROR", picks: 0, invented: [], unverified: 0,
        toolCalls, seconds: Math.round((Date.now() - started) / 100) / 10, error: msg,
      });
      console.log(`ERROR  ${msg}`);
    }
  }

  const errors  = rows.filter((r) => r.status === "ERROR");
  const empty   = rows.filter((r) => r.status === "EMPTY");
  const invent  = rows.filter((r) => r.status === "INVENT");
  const shouldnt = rows.filter((r) => r.status === "SHOULDNT");
  const passed  = rows.filter((r) => r.status === "PASS");
  const answered = rows.filter((r) => r.picks > 0);
  const totalPicks = rows.reduce((n, r) => n + r.picks, 0);
  const totalInvented = rows.reduce((n, r) => n + r.invented.length, 0);

  console.log("\n" + "-".repeat(64));
  console.log(`Prompts:            ${rows.length}`);
  // Count by what happened, not by whether it was graded a pass — otherwise
  // the lines do not add up to the number of prompts, which is how a summary
  // starts quietly misleading whoever reads it.
  const namedNothing = rows.filter((r) => r.status !== "ERROR" && r.picks === 0);
  const rightlySilent = namedNothing.filter((r) => r.status === "PASS");

  console.log(`  answered a place: ${answered.length}`);
  console.log(
    `  named nothing:    ${namedNothing.length}` +
    (namedNothing.length ? `  (${rightlySilent.length} correctly — no such place exists)` : "")
  );
  console.log(`  errored:          ${errors.length}`);
  console.log(`Places named:       ${totalPicks}`);
  console.log(`Not in any result:  ${totalInvented}`);

  // The rate describes only the prompts that named something. Printing it
  // beside an empty run would be the same lie the EMPTY state exists to stop.
  if (totalPicks) {
    const rate = ((totalPicks - totalInvented) / totalPicks) * 100;
    console.log(`Grounding rate:     ${rate.toFixed(1)}%  (over ${answered.length} prompt(s) that named a place)`);
  } else {
    console.log(`Grounding rate:     n/a — nothing was named, so there is nothing to ground.`);
  }

  if (empty.length) {
    console.log(`\n${empty.length} prompt(s) returned no places. Not a pass — the agent did not answer:`);
    for (const e of empty) console.log(`  ${e.id} (${e.toolCalls} tool calls)`);
  }
  if (shouldnt.length) {
    console.log(`\n${shouldnt.length} prompt(s) named a place where "none exist" was the honest answer:`);
    for (const e of shouldnt) console.log(`  ${e.id}`);
  }
  if (invent.length) {
    console.log(`\n${invent.length} prompt(s) named a place no search returned:`);
    for (const e of invent) console.log(`  ${e.id}: ${e.invented.join("; ")}`);
  }
  if (errors.length) {
    console.log(`\n${errors.length} prompt(s) errored:`);
    for (const e of errors) console.log(`  ${e.id}: ${e.error}`);
  }

  console.log("-".repeat(64));
  const healthy = passed.length === rows.length;
  console.log(
    healthy
      ? "\nAll prompts named real places and none were invented."
      : "\nNot a clean run. An empty or errored prompt is not a passing prompt."
  );

  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
