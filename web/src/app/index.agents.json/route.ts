// https://w3gent.vercel.app/index.agents.json: W3GENT's WebAgentica signed agent index (Plan 7b, Docs #signed-index).
import { fetchSignedIndex } from "@/server/index-json.js";

export const dynamic = "force-dynamic";

export async function GET() {
  return fetchSignedIndex("index");
}
