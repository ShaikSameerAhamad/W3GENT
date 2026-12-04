// The file check of a site as JSON: ?site=&network=
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "check");

export const GET = handle;
