/**
 * Review lookup.
 *
 * There is no free source of review text. OpenStreetMap has none, Yelp moved
 * its API behind paid plans, and Google charges per request AND restricts
 * caching the review content. So this is a pluggable provider that is OFF
 * unless a key is configured, and says so plainly when it is off rather than
 * letting the model quietly guess and present the guess as research.
 *
 * To turn it on, put a Google Places API key in .env:
 *     GOOGLE_PLACES_API_KEY="..."
 * Billing applies per request. Reviews are returned to the model for judgement
 * and are never written to our database — storing them breaks Google's terms.
 */

export type ReviewLookup = {
  configured: boolean;
  place?: string;
  rating?: number;
  ratingCount?: number;
  reviews: { rating?: number; text: string }[];
  note: string;
};

const KEY = process.env.GOOGLE_PLACES_API_KEY;

export async function readReviews(
  name: string,
  lat: number,
  lng: number
): Promise<ReviewLookup> {
  if (!KEY) {
    return {
      configured: false,
      reviews: [],
      note:
        "No review source is configured, so nothing about the crowd, the atmosphere " +
        "or the lighting at this place can be checked. Do not guess at those from " +
        "the name or the neighbourhood — say plainly that reviews were unavailable.",
    };
  }

  // Find the place by name near the coordinates we already have.
  const searchRes = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": KEY,
      "X-Goog-FieldMask": "places.id,places.displayName,places.rating,places.userRatingCount",
    },
    body: JSON.stringify({
      textQuery: name,
      locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 500 } },
      maxResultCount: 1,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!searchRes.ok) {
    throw new Error(`Places search failed: HTTP ${searchRes.status}`);
  }

  const found = (await searchRes.json())?.places?.[0];
  if (!found?.id) {
    return {
      configured: true,
      reviews: [],
      note: `No listing was found for "${name}", so there are no reviews to read. Say that rather than inferring.`,
    };
  }

  const detailRes = await fetch(
    `https://places.googleapis.com/v1/places/${found.id}`,
    {
      headers: {
        "X-Goog-Api-Key": KEY,
        "X-Goog-FieldMask": "displayName,rating,userRatingCount,reviews",
      },
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!detailRes.ok) throw new Error(`Place details failed: HTTP ${detailRes.status}`);
  const detail = await detailRes.json();

  const reviews = (detail.reviews ?? [])
    .map((r: any) => ({
      rating: r.rating,
      text: String(r.text?.text ?? r.originalText?.text ?? "").slice(0, 900),
    }))
    .filter((r: any) => r.text);

  return {
    configured: true,
    place: detail.displayName?.text ?? found.displayName?.text ?? name,
    rating: detail.rating,
    ratingCount: detail.userRatingCount,
    reviews,
    note:
      reviews.length
        ? "Read these for what the user actually asked about. Judge meaning, not keywords — " +
          "\"not a college crowd\" and \"packed with students\" say opposite things about the " +
          "same words. A handful of reviews is a weak sample: report what they suggest and " +
          "that it is a handful, never as established fact."
        : "This listing has no review text available. Say so rather than inferring.",
  };
}
