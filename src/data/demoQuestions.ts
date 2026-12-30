/**
 * The three questions shown on /ask, and the point each one makes.
 *
 * Their answers are recorded ahead of time by `npm run capture-demos` and
 * replayed from src/data/demos.json, so clicking one costs nothing and
 * returns instantly. Change a question here and the recording has to be
 * made again, or the site falls back to asking the model live.
 */
export const DEMO_ORIGIN = { lat: 37.7749, lng: -122.4194, label: "San Francisco" };

export const DEMO_QUESTIONS = [
  // Two searches where the second cannot start until the first has answered.
  // This is the one that shows it is an agent and not a search box.
  "A hiking trail for Sunday morning that isn't too windy, and a coffee shop within a mile of the trailhead.",
  // The plainest possible request — proof it handles ordinary questions.
  "Somewhere quiet to read for two hours this afternoon, walking distance.",
  // The forecast has to decide the answer, not decorate it.
  "Best spot to watch the sunset tonight if the sky cooperates.",
] as const;
