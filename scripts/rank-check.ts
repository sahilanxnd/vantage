/**
 * Behaviour checks for the /tonight ranker. No test framework — run it with
 *   npx tsx scripts/rank-check.ts
 * It exits non-zero on the first failed assertion, so it works in CI too.
 *
 * These lock in the decisions that make the ranker the product: sunset spots
 * win at golden hour when the sky is clear, low cloud demotes them, exposed
 * places suffer in wind, and lit places win after dark.
 */
import { rankPlaces } from "../src/lib/rank";
import { sunTimes } from "../src/lib/sun";
import type { WeatherWindow } from "../src/lib/agent/weather";

const ORIGIN = { lat: 37.7749, lng: -122.4194 };

const P = (o: Partial<any>): any => ({
  id: o.name, slug: o.name, name: o.name, city: "SF", country: "US",
  kind: "viewpoint", lat: 37.75, lng: -122.45, elevation: 100,
  bearingMin: 0, bearingMax: 360, costTier: "free", indoor: false, lit: false,
  tags: "", blurb: "A place.", note: "", ...o,
});

const westView = P({ name: "West View", tags: "sunset", bearingMin: 240, bearingMax: 320, elevation: 130 });
const eastView = P({ name: "East View", bearingMin: 30, bearingMax: 150 });
const litPark = P({ name: "Lit Park", kind: "park", lit: true, elevation: 40 });
const beach = P({ name: "Exposed Beach", kind: "beach", tags: "sunset", bearingMin: 230, bearingMax: 320, elevation: 4 });
const places = [westView, eastView, litPark, beach];

const clear: WeatherWindow = { date:"",from:"",to:"", temperatureC:{min:15,max:20}, windKph:{avg:8,max:14}, precipitationChancePct:5, cloudCover:{low:10,mid:20,high:40}, summary:"clear" };
const lowCloud: WeatherWindow = { ...clear, cloudCover:{low:85,mid:40,high:20}, summary:"overcast" };
const windy: WeatherWindow = { ...clear, windKph:{avg:30,max:42}, summary:"windy" };

const sun = sunTimes(new Date("2026-08-28T20:00:00Z"), ORIGIN.lat, ORIGIN.lng);
const golden = new Date(sun.sunset.getTime() - 20 * 60000);
const night = new Date(sun.sunset.getTime() + 3 * 3600_000);

let failures = 0;
function check(name: string, cond: boolean) {
  console.log(`${cond ? "  ok  " : "FAIL  "} ${name}`);
  if (!cond) failures++;
}
const rank = (now: Date, w?: WeatherWindow) => rankPlaces(places, { now, origin: ORIGIN, weather: w });
const topName = (r: ReturnType<typeof rank>) => r.picks[0]?.place.name;
const scoreOf = (r: ReturnType<typeof rank>, n: string) => r.ranked.find((x) => x.place.name === n)!.score;

check("golden phase is detected 20m before sunset", /Sunset/.test(rank(golden, clear).conditionLine));
check("clear golden hour: a west-facing sunset spot is #1", ["West View", "Exposed Beach"].includes(topName(rank(golden, clear))!));
check("east-facing viewpoint scores below west at golden hour", scoreOf(rank(golden, clear), "East View") < scoreOf(rank(golden, clear), "West View"));
check("low cloud demotes the west sunset spot below the lit park", scoreOf(rank(golden, lowCloud), "West View") < scoreOf(rank(golden, lowCloud), "Lit Park"));
check("wind penalises the exposed beach vs calm", scoreOf(rank(golden, windy), "Exposed Beach") < scoreOf(rank(golden, clear), "Exposed Beach"));
check("after dark: the lit park beats an unlit viewpoint", scoreOf(rank(night, clear), "Lit Park") > scoreOf(rank(night, clear), "West View"));
check("no weather: it still ranks and says the gate is off", /gate is off/.test(rank(golden, undefined).conditionLine));

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll ranker checks passed.");
process.exit(failures ? 1 : 0);
