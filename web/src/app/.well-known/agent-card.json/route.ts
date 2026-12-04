// The A2A Agent Card for /a2a.
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "card");

export const GET = handle;
