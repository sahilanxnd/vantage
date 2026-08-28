import type Anthropic from "@anthropic-ai/sdk";
import { getWeatherWindow } from "./weather";
import { KINDS, searchPlaces } from "./places";

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_weather",
    description:
      "Forecast for a place and a time window. Returns temperature range, wind, " +
      "chance of rain, and cloud cover split by altitude. Call this before " +
      "recommending anywhere outdoors, or whenever the user mentions weather.",
    input_schema: {
      type: "object",
      properties: {
        lat: { type: "number" },
        lng: { type: "number" },
        start: { type: "string", description: "ISO 8601 local start of the window, e.g. 2026-09-02T20:00" },
        end: { type: "string", description: "ISO 8601 local end of the window" },
      },
      required: ["lat", "lng", "start", "end"],
    },
  },
  {
    name: "search_places",
    description:
      "Find real places near a point, from OpenStreetMap plus our curated list. " +
      "This is the ONLY way to learn that a place exists. Returns name, exact " +
      "coordinates, distance, and opening hours where OSM has them.",
    input_schema: {
      type: "object",
      properties: {
        lat: { type: "number" },
        lng: { type: "number" },
        radius_miles: { type: "number", description: "Max 50." },
        kinds: {
          type: "array",
          items: { type: "string", enum: Object.keys(KINDS) },
          description: "One or more categories to search for.",
        },
        name_contains: { type: "string", description: "Optional substring filter on the name." },
        limit: { type: "number", description: "Default 25, max 60." },
      },
      required: ["lat", "lng", "radius_miles", "kinds"],
    },
  },
  {
    name: "search_near_place",
    description:
      "Search around a place you already found, rather than around the user. " +
      "Use this for follow-on questions like 'a liquor store within a mile of " +
      "that bar' or 'a station near it'. You must pass the anchor place's real " +
      "name and coordinates from an earlier search_places result.",
    input_schema: {
      type: "object",
      properties: {
        anchor_name: { type: "string", description: "Name of the place you are searching around." },
        anchor_lat: { type: "number" },
        anchor_lng: { type: "number" },
        radius_miles: { type: "number" },
        kinds: { type: "array", items: { type: "string", enum: Object.keys(KINDS) } },
        limit: { type: "number" },
      },
      required: ["anchor_name", "anchor_lat", "anchor_lng", "radius_miles", "kinds"],
    },
  },
  {
    name: "present_results",
    description:
      "Deliver the final answer. Call this exactly once, last. Every place you " +
      "name here must have come from a tool result — never from memory.",
    input_schema: {
      type: "object",
      properties: {
        answer: {
          type: "string",
          description: "Two to four sentences, spoken to the user. Say what you picked and why.",
        },
        picks: {
          type: "array",
          description: "Up to 3, best first.",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              lat: { type: "number" },
              lng: { type: "number" },
              kind: { type: "string" },
              distance_miles: { type: "number" },
              why: { type: "string", description: "One sentence. Tie it to what they asked for." },
              nearby: {
                type: "array",
                description: "Anything found around this place by search_near_place.",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    kind: { type: "string" },
                    distance_miles: { type: "number" },
                  },
                  required: ["name", "kind", "distance_miles"],
                },
              },
            },
            required: ["name", "lat", "lng", "kind", "distance_miles", "why"],
          },
        },
        unverified: {
          type: "array",
          description:
            "Anything the user asked for that you could NOT confirm from data — " +
            "how busy it is, the crowd, the lighting, the vibe. State the guess " +
            "and what it rests on. Be honest; an empty list is suspicious.",
          items: { type: "string" },
        },
        excluded: {
          type: "array",
          description: "Things you ruled out and why, e.g. 'too windy for the roof terrace'.",
          items: { type: "string" },
        },
      },
      required: ["answer", "picks", "unverified"],
    },
  },
];

export async function runTool(name: string, input: any): Promise<unknown> {
  switch (name) {
    case "get_weather":
      return getWeatherWindow(input.lat, input.lng, input.start, input.end);

    case "search_places":
      return searchPlaces({
        lat: input.lat,
        lng: input.lng,
        radiusMiles: input.radius_miles,
        kinds: input.kinds,
        nameContains: input.name_contains,
        limit: input.limit,
      });

    case "search_near_place": {
      const out = await searchPlaces({
        lat: input.anchor_lat,
        lng: input.anchor_lng,
        radiusMiles: input.radius_miles,
        kinds: input.kinds,
        limit: input.limit ?? 10,
      });
      return { anchor: input.anchor_name, ...out };
    }

    default:
      throw new Error(`No such tool: ${name}`);
  }
}
