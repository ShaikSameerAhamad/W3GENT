// Thin wrapper: all logic (allowlist, cookie, header stripping) lives in src/server/backend.js.
import { proxyApi } from "@/server/backend.js";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ route: string[] }> };

async function handle(req: Request, ctx: Ctx) {
  const { route } = await ctx.params;
  return proxyApi(req, route.join("/"), { env: process.env });
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
export const PATCH = handle;
export const PUT = handle;
