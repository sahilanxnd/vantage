/**
 * Compact solar calculator (NOAA-style approximations). Pure and deterministic
 * — no network, no reliance on the server clock's timezone — so the ranker can
 * be reasoned about and unit-tested. Everything is computed in UTC and returned
 * as Date instants, which compare correctly regardless of display timezone.
 *
 * Accuracy is a few minutes on the times and under a degree on the azimuth,
 * which is plenty for "is golden hour close?" and "does this spot face the
 * sunset?".
 */

const RAD = Math.PI / 180;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

function dayOfYear(d: Date): number {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - start) / 86400000);
}

/** Solar declination in degrees (±0.5°). */
export function solarDeclinationDeg(date: Date): number {
  const n = dayOfYear(date);
  return -23.44 * Math.cos(RAD * (360 / 365) * (n + 10));
}

/** Equation of time in minutes — the sundial-vs-clock correction. */
function equationOfTimeMin(date: Date): number {
  const b = RAD * (360 / 364) * (dayOfYear(date) - 81);
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

/**
 * Compass bearing (degrees clockwise from true north) where the sun sets on
 * this date at this latitude. Due west at the equinoxes, swinging north in
 * summer and south in winter. This is what we match a viewpoint's open horizon
 * against.
 */
export function sunsetAzimuthDeg(date: Date, latDeg: number): number {
  const dec = solarDeclinationDeg(date) * RAD;
  const lat = latDeg * RAD;
  const a = Math.acos(clamp(Math.sin(dec) / Math.cos(lat), -1, 1)) / RAD; // sunrise azimuth from N
  return 360 - a; // sunset mirrors it across the N–S line
}

function eventUTC(date: Date, latDeg: number, lngDeg: number, setting: boolean): Date {
  const dec = solarDeclinationDeg(date) * RAD;
  const lat = latDeg * RAD;
  const cosH = clamp(-Math.tan(lat) * Math.tan(dec), -1, 1);
  const hDeg = Math.acos(cosH) / RAD; // half-day arc in degrees
  const solarNoonUTCmin = 720 - 4 * lngDeg - equationOfTimeMin(date); // minutes past UTC midnight
  const mins = solarNoonUTCmin + (setting ? 1 : -1) * 4 * hDeg; // 4 minutes per degree
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return new Date(midnight + mins * 60000);
}

export function sunsetUTC(date: Date, latDeg: number, lngDeg: number): Date {
  return eventUTC(date, latDeg, lngDeg, true);
}
export function sunriseUTC(date: Date, latDeg: number, lngDeg: number): Date {
  return eventUTC(date, latDeg, lngDeg, false);
}

export type SunTimes = {
  sunrise: Date;
  sunset: Date;
  goldenHourStart: Date; // ~40 min before sunset, when the light turns
  sunsetAzimuth: number;
};

export function sunTimes(now: Date, latDeg: number, lngDeg: number): SunTimes {
  // Anchor the sun events to the *local* calendar day, not the UTC one. An
  // evening in a far-west timezone is already past UTC midnight, so keying off
  // the UTC date would pick tomorrow's sunset. A longitude-based offset lands on
  // the right day (DST can shift it by an hour, which only matters within an
  // hour of local midnight — never near sunset).
  const tzGuessH = Math.round(lngDeg / 15);
  const local = new Date(now.getTime() + tzGuessH * 3_600_000);
  const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 12));

  const sunset = sunsetUTC(day, latDeg, lngDeg);
  return {
    sunrise: sunriseUTC(day, latDeg, lngDeg),
    sunset,
    goldenHourStart: new Date(sunset.getTime() - 40 * 60000),
    sunsetAzimuth: sunsetAzimuthDeg(day, latDeg),
  };
}
