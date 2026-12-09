// W3GENT Events: the token endpoint (authorization code with PKCE, refresh).
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "oauth/token");

export const POST = handle;
export const OPTIONS = handle;
