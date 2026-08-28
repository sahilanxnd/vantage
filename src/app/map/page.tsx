import { listPlaces } from "@/lib/queries";
import MapView from "@/components/MapView";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  const places = await listPlaces();

  // Placeholder for the ranker. Right now it is just the three highest
  // open-horizon viewpoints; later this is where weather and preferences go.
  const picks = places
    .filter((p) => p.kind === "viewpoint")
    .sort((a, b) => b.elevation - a.elevation)
    .slice(0, 3)
    .map((p) => p.slug);

  return <MapView places={places} picks={picks} />;
}
