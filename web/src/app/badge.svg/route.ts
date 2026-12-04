// A README badge with the last file check: ?site=&network=
import { proxyAgent } from "@/server/agent-proxy.js";

export const dynamic = "force-dynamic";

const handle = (req: Request) => proxyAgent(req, "badge");

export const GET = handle;
