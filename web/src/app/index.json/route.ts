// https://w3gent.vercel.app/index.json — W3GENT's open index as a public CC0 file (see Docs, "How the index works").
import { fetchIndexJson } from "@/server/index-json.js";

export const dynamic = "force-dynamic";

export async function GET() {
  return fetchIndexJson();
}
