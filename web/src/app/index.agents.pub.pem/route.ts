// https://w3gent.vercel.app/index.agents.pub.pem: the Ed25519 public key that signs index.agents.json.
import { fetchSignedIndex } from "@/server/index-json.js";

export const dynamic = "force-dynamic";

export async function GET() {
  return fetchSignedIndex("key");
}
