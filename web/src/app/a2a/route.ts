// W3GENT over A2A 1.0 (JSON-RPC).
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "a2a");

export const GET = handle;
export const POST = handle;
export const OPTIONS = handle;
