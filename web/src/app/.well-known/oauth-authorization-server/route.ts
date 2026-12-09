// W3GENT Events: OAuth authorization server metadata (RFC 8414).
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "oauth-meta/server");

export const GET = handle;
export const OPTIONS = handle;
