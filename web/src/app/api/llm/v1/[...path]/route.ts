// Thin wrapper: the free demo AI proxy lives in src/server/llm-proxy.js.
import { proxyLlm } from "@/server/llm-proxy.js";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxyLlm(req, path.join("/"), { env: process.env });
}

export const GET = handle;
export const POST = handle;
