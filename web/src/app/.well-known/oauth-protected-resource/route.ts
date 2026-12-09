// W3GENT Events: OAuth protected resource metadata for /mcp (RFC 9728).
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "oauth-meta/resource");

export const GET = handle;
export const OPTIONS = handle;
