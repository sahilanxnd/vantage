import { listPlaces } from "@/lib/queries";
import AskWorkspace from "@/components/AskWorkspace";

export const dynamic = "force-dynamic";

export default async function AskPage() {
  // The curated places render as the quiet background layer; the agent's
  // results pin on top of them as the conversation goes.
  const places = await listPlaces();
  return <AskWorkspace places={places} />;
}
