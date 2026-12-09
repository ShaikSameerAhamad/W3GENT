// W3GENT Events: dynamic client registration for MCP clients (RFC 7591).
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "oauth/register");

export const POST = handle;
export const OPTIONS = handle;
