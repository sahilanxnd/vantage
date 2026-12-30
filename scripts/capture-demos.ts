import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { runAgent } from "../src/lib/agent/run";
import { DEMO_QUESTIONS, DEMO_ORIGIN } from "../src/data/demoQuestions";

/**
 * Records three real agent runs and saves them to disk.
 *
 * The public site replays these instead of calling the model, so a visitor
 * sees genuine output in about two seconds, signs up for nothing, and costs
 * nothing. Only someone who types their own question spends anything.
 *
 * These are real runs, not hand-written examples. Nothing in them is invented,
 * which matters more here than anywhere else in the project — a demo of a
 * system whose whole point is not making places up cannot itself contain a
 * made-up place.
 *
 * Re-run it whenever the agent changes meaningfully, so the demo does not
 * drift away from what the live agent would now say:
 *
 *   npm run capture-demos
 */
async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("No ANTHROPIC_API_KEY. These have to be real runs, so there is nothing to record without one.");
    process.exit(1);
  }

  const out: Record<string, unknown> = {
    capturedAt: new Date().toISOString(),
    origin: DEMO_ORIGIN,
    answers: {},
  };

  for (const q of DEMO_QUESTIONS) {
    process.stdout.write(`  "${q.slice(0, 54)}${q.length > 54 ? "..." : ""}" `);
    const started = Date.now();
    try {
      const reply = await runAgent({
        message: q,
        lat: DEMO_ORIGIN.lat,
        lng: DEMO_ORIGIN.lng,
        placeLabel: DEMO_ORIGIN.label,
        timezone: "America/Los_Angeles",
      });
      // A reply with no places is not a demo. It happened: a failing search
      // returned an honest "I could not find anything", which is correct
      // behaviour from the agent and useless as the first thing a visitor
      // sees. The earlier version saved it anyway, because the call had not
      // thrown. Succeeding at returning nothing is still not succeeding.
      if (!reply.picks.length) {
        console.log(`EMPTY — named no places in ${Math.round((Date.now() - started) / 1000)}s`);
        console.log(`  it said: ${(reply.answer || "").slice(0, 160)}`);
        console.error("\nNot writing the file: a demo that recommends nothing is not a demo.");
        console.error("Fix whatever made the search come back empty, then run this again.");
        process.exit(1);
      }
      (out.answers as Record<string, unknown>)[q] = reply;
      console.log(`ok — ${reply.picks.length} picks in ${Math.round((Date.now() - started) / 1000)}s`);
    } catch (e) {
      console.log(`FAILED — ${e instanceof Error ? e.message : String(e)}`);
      console.error("\nNot writing the file: a half-captured demo is worse than none.");
      process.exit(1);
    }
  }

  const dir = join(process.cwd(), "src", "data");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "demos.json");
  writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(`\nSaved to src/data/demos.json. Commit it — the deployed site reads this file.`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
