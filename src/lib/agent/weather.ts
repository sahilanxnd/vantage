/**
 * Open-Meteo. No API key, no signup, and it splits cloud cover by altitude —
 * which is the number that actually predicts whether a sunset has colour.
 */
const BASE = "https://api.open-meteo.com/v1/forecast";

export type WeatherWindow = {
  date: string;
  from: string;
  to: string;
  temperatureC: { min: number; max: number };
  windKph: { avg: number; max: number };
  precipitationChancePct: number;
  cloudCover: { low: number; mid: number; high: number };
  summary: string;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;

export async function getWeatherWindow(
  lat: number,
  lng: number,
  startISO: string,
  endISO: string
): Promise<WeatherWindow> {
  const start = new Date(startISO);
  const end = new Date(endISO);
  const day = startISO.slice(0, 10);

  const url =
    `${BASE}?latitude=${lat}&longitude=${lng}` +
    `&hourly=temperature_2m,wind_speed_10m,precipitation_probability,` +
    `cloud_cover_low,cloud_cover_mid,cloud_cover_high` +
    `&start_date=${day}&end_date=${endISO.slice(0, 10)}&timezone=auto`;

  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Weather lookup failed (${res.status}).`);
  const data = await res.json();

  const times: string[] = data.hourly?.time ?? [];
  const keep: number[] = [];
  times.forEach((t, i) => {
    const at = new Date(t);
    if (at >= start && at <= end) keep.push(i);
  });
  const idx = keep.length ? keep : times.map((_, i) => i).slice(0, 24);

  const pick = (k: string) => idx.map((i) => data.hourly[k][i] as number);
  const temps = pick("temperature_2m");
  const winds = pick("wind_speed_10m");

  const w: WeatherWindow = {
    date: day,
    from: startISO,
    to: endISO,
    temperatureC: { min: r1(Math.min(...temps)), max: r1(Math.max(...temps)) },
    windKph: { avg: r1(avg(winds)), max: r1(Math.max(...winds)) },
    precipitationChancePct: Math.round(Math.max(...pick("precipitation_probability"))),
    cloudCover: {
      low: Math.round(avg(pick("cloud_cover_low"))),
      mid: Math.round(avg(pick("cloud_cover_mid"))),
      high: Math.round(avg(pick("cloud_cover_high"))),
    },
    summary: "",
  };

  const bits: string[] = [];
  bits.push(`${w.temperatureC.min}–${w.temperatureC.max}°C`);
  bits.push(
    w.windKph.max < 15 ? "calm" : w.windKph.max < 30 ? "breezy" : "windy"
  );
  if (w.precipitationChancePct >= 40) bits.push(`${w.precipitationChancePct}% chance of rain`);
  w.summary = bits.join(", ");

  return w;
}
