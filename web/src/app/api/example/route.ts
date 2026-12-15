// The judge's read-only example (refine design §5.4): VoltParts' real public dashboard, read on the
// server with the backend key, or { ok: false } when no example is configured or it is turned off.
import { exampleFor } from "@/lib/app/example.js";
import { fetchPublicDashboard } from "@/server/dashboard.js";

export const revalidate = 60;

export async function GET() {
  const example = await exampleFor(process.env, (token) => fetchPublicDashboard(token));
  return Response.json(example ? { ok: true, example } : { ok: false }, { headers: { "cache-control": "public, max-age=60" } });
}
