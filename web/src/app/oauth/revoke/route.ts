// W3GENT Events: token revocation (RFC 7009).
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "oauth/revoke");

export const POST = handle;
export const OPTIONS = handle;
