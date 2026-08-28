export type SeedPlace = {
  slug: string; name: string; city: string; country: string; kind: string;
  lat: number; lng: number; elevation: number;
  bearingMin: number; bearingMax: number;
  costTier: string; indoor: boolean; lit: boolean;
  tags: string; blurb: string; note: string;
};

/**
 * Hand-curated starter set. Curation is the product here — resist the urge
 * to bulk-import. When you wire OpenStreetMap later, these stay as the
 * "known good" rows and imported places get a lower confidence score.
 */
export const PLACES: SeedPlace[] = [
  { slug: "bernal-heights-summit", name: "Bernal Heights Summit", city: "San Francisco", country: "US",
    kind: "viewpoint", lat: 37.7434, lng: -122.4161, elevation: 133, bearingMin: 200, bearingMax: 330,
    costTier: "free", indoor: false, lit: false, tags: "sunset,quiet,parking,date,dogs",
    blurb: "Open hilltop with a clear western horizon. Usually above the fog when the marine layer is low.",
    note: "Street parking on Bernal Heights Blvd fills by 7:30. Last 200 m is packed dirt." },

  { slug: "twin-peaks", name: "Twin Peaks", city: "San Francisco", country: "US",
    kind: "viewpoint", lat: 37.7544, lng: -122.4477, elevation: 281, bearingMin: 0, bearingMax: 360,
    costTier: "free", indoor: false, lit: false, tags: "sunset,views,parking,group",
    blurb: "The highest easy-access viewpoint in the city. 360 degrees, and high enough to sit above most fog.",
    note: "Windy and 5-8 degrees colder than downtown. Gets busy with tour buses until about 8." },

  { slug: "corona-heights-park", name: "Corona Heights Park", city: "San Francisco", country: "US",
    kind: "park", lat: 37.7655, lng: -122.4383, elevation: 156, bearingMin: 60, bearingMax: 300,
    costTier: "free", indoor: false, lit: false, tags: "sunset,quiet,date,steep",
    blurb: "Bare rock outcrop above the Castro. Steeper than it looks, and quieter than Twin Peaks for it.",
    note: "No parking lot — park on Roosevelt Way and walk up. The rock is slippery when damp." },

  { slug: "grand-view-park", name: "Grand View Park", city: "San Francisco", country: "US",
    kind: "viewpoint", lat: 37.7556, lng: -122.474, elevation: 205, bearingMin: 210, bearingMax: 330,
    costTier: "free", indoor: false, lit: false, tags: "sunset,quiet,stairs,photography",
    blurb: "Small sandy summit reached by the Moraga tiled steps. Faces straight out at the ocean.",
    note: "163 steps up. Nothing at the top but a bench and the view — bring what you need." },

  { slug: "tank-hill", name: "Tank Hill", city: "San Francisco", country: "US",
    kind: "viewpoint", lat: 37.7601, lng: -122.4479, elevation: 200, bearingMin: 30, bearingMax: 200,
    costTier: "free", indoor: false, lit: false, tags: "sunset,quiet,date,local",
    blurb: "Locals' hill. Faces east over downtown, so it catches the light rather than the sun itself.",
    note: "Better for the glow on the buildings than for the sunset itself. Almost never crowded." },

  { slug: "mount-davidson", name: "Mount Davidson", city: "San Francisco", country: "US",
    kind: "viewpoint", lat: 37.7383, lng: -122.4544, elevation: 282, bearingMin: 180, bearingMax: 340,
    costTier: "free", indoor: false, lit: false, tags: "sunset,quiet,trees,hike",
    blurb: "The actual highest point in San Francisco, wooded most of the way up with a clearing at the top.",
    note: "Trail is unlit and genuinely dark after sunset. Go up with time to spare, or bring a torch." },

  { slug: "baker-beach", name: "Baker Beach", city: "San Francisco", country: "US",
    kind: "beach", lat: 37.7936, lng: -122.4836, elevation: 5, bearingMin: 200, bearingMax: 330,
    costTier: "free", indoor: false, lit: false, tags: "sunset,beach,bridge,group,firepit",
    blurb: "Sand with the Golden Gate on your right. First to be swallowed when the fog comes in.",
    note: "Fires are not permitted here. Parking lot closes at sunset — check the posted time." },

  { slug: "marshalls-beach", name: "Marshall's Beach", city: "San Francisco", country: "US",
    kind: "beach", lat: 37.7995, lng: -122.4795, elevation: 4, bearingMin: 230, bearingMax: 330,
    costTier: "free", indoor: false, lit: false, tags: "sunset,quiet,beach,photography,scramble",
    blurb: "Below the Batteries to Bluffs trail. The bridge view most photographers are actually after.",
    note: "Steep steps down and back up in the dark. Not the one if anyone is tired." },

  { slug: "lands-end-lookout", name: "Lands End Lookout", city: "San Francisco", country: "US",
    kind: "viewpoint", lat: 37.78, lng: -122.5077, elevation: 60, bearingMin: 210, bearingMax: 330,
    costTier: "free", indoor: false, lit: true, tags: "sunset,coastal,walk,date,parking",
    blurb: "Cliff path above the Sutro Baths ruins, looking straight out at the open Pacific.",
    note: "Lot fills early on clear evenings. The coastal trail is lit only at the visitor centre end." },

  { slug: "ocean-beach", name: "Ocean Beach", city: "San Francisco", country: "US",
    kind: "beach", lat: 37.7594, lng: -122.5107, elevation: 3, bearingMin: 230, bearingMax: 310,
    costTier: "free", indoor: false, lit: false, tags: "sunset,beach,firepit,group,wind",
    blurb: "Four miles of open sand facing due west. Fire rings at the south end, first come first served.",
    note: "Foggiest place on this list — check before you drive out. Rip currents; do not swim." },

  { slug: "fort-point", name: "Fort Point", city: "San Francisco", country: "US",
    kind: "waterfront", lat: 37.8107, lng: -122.477, elevation: 8, bearingMin: 250, bearingMax: 340,
    costTier: "free", indoor: false, lit: true, tags: "sunset,bridge,photography,wind",
    blurb: "Directly under the Golden Gate. The angle everyone knows, and it still works.",
    note: "Exposed and loud with wind off the water. Fort itself closes before sunset most days." },

  { slug: "battery-spencer", name: "Battery Spencer", city: "Sausalito", country: "US",
    kind: "viewpoint", lat: 37.8329, lng: -122.4823, elevation: 200, bearingMin: 100, bearingMax: 260,
    costTier: "free", indoor: false, lit: false, tags: "sunset,bridge,views,drive,date",
    blurb: "Looking back at the bridge and the city from the Marin headland. Worth the bridge toll.",
    note: "Tiny lot, one-way road, and a toll coming back south. Leave earlier than you think." },

  { slug: "hawk-hill", name: "Hawk Hill", city: "Sausalito", country: "US",
    kind: "viewpoint", lat: 37.8267, lng: -122.4995, elevation: 280, bearingMin: 90, bearingMax: 300,
    costTier: "free", indoor: false, lit: false, tags: "sunset,drive,views,quiet,cold",
    blurb: "Higher and quieter than Battery Spencer, and above the fog more often than not.",
    note: "The road up is narrow and one-way in places. Genuinely cold after dark." },

  { slug: "treasure-island", name: "Treasure Island Overlook", city: "San Francisco", country: "US",
    kind: "viewpoint", lat: 37.8235, lng: -122.3707, elevation: 10, bearingMin: 200, bearingMax: 300,
    costTier: "free", indoor: false, lit: true, tags: "skyline,date,parking,easy",
    blurb: "Flat, easy, and pointed straight at the downtown skyline as the lights come on.",
    note: "Best just after sunset rather than during it — this one is about the city, not the sun." },

  { slug: "dolores-park", name: "Dolores Park", city: "San Francisco", country: "US",
    kind: "park", lat: 37.7596, lng: -122.4269, elevation: 40, bearingMin: 0, bearingMax: 180,
    costTier: "free", indoor: false, lit: true, tags: "group,lively,skyline,food,transit",
    blurb: "Sloped lawn facing the skyline. Loud, social, and the easiest place to meet people.",
    note: "Busy every warm evening. Alcohol rules are enforced unevenly; bins overflow by 7." },

  { slug: "alamo-square", name: "Alamo Square", city: "San Francisco", country: "US",
    kind: "park", lat: 37.7763, lng: -122.4346, elevation: 70, bearingMin: 60, bearingMax: 160,
    costTier: "free", indoor: false, lit: true, tags: "easy,transit,date,quiet",
    blurb: "Gentle hill, the painted houses on one side and the skyline on the other.",
    note: "Gates close at 10. More about golden light on the houses than the sunset itself." },

  { slug: "pier-14", name: "Pier 14", city: "San Francisco", country: "US",
    kind: "waterfront", lat: 37.7917, lng: -122.3894, elevation: 2, bearingMin: 60, bearingMax: 200,
    costTier: "free", indoor: false, lit: true, tags: "easy,transit,date,seating,lit",
    blurb: "Short public pier with benches, lit, and open until 10. The low-effort option.",
    note: "Faces the Bay Bridge, not the sunset. Good when you want to sit and talk." },

  { slug: "gg-park-windmill", name: "Dutch Windmill, Golden Gate Park", city: "San Francisco", country: "US",
    kind: "park", lat: 37.7699, lng: -122.5107, elevation: 12, bearingMin: 210, bearingMax: 310,
    costTier: "free", indoor: false, lit: false, tags: "quiet,garden,photography,parking",
    blurb: "Tulip garden at the ocean end of the park, a two-minute walk from the beach.",
    note: "Parking on the Great Highway side. Quiet even when Ocean Beach is not." }
];
