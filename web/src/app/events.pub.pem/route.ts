// https://w3gent.vercel.app/events.pub.pem: the Ed25519 public key that signs callbacks to calling sites.
import { fetchEventsKey } from "@/server/index-json.js";
export const dynamic = "force-dynamic";
export async function GET() {
  return fetchEventsKey();
}
