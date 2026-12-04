// W3GENT's MCP server (Streamable HTTP, stateless).
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "mcp");

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
export const OPTIONS = handle;
