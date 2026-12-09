// What the MCP and A2A endpoints share (differentiator 7): public JSON-RPC over HTTP. No cookies
// or credentials are read, so any web origin may call.
export const MAX_RPC_BYTES = 16384;

export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, a2a-version, a2a-extensions",
  // W3GENT Events: a browser client reads the 401 challenge that starts OAuth.
  "access-control-expose-headers": "www-authenticate",
  "access-control-max-age": "86400",
};

export function respond(body, status = 200, headers = {}) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { ...(body === null ? {} : { "content-type": "application/json; charset=utf-8" }), "cache-control": "no-store", "x-content-type-options": "nosniff", ...CORS, ...headers },
  });
}

export const failure = (id, code, message, data) => ({ jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } });
export const success = (id, result) => ({ jsonrpc: "2.0", id, result });

// An Origin header, when sent, must be a web origin.
export function originOk(request) {
  const origin = request.headers.get("origin");
  if (origin === null) return true;
  try {
    const u = new URL(origin);
    return /^https?:$/.test(u.protocol) && u.origin === origin;
  } catch {
    return false;
  }
}

// One JSON-RPC request or notification; anything else is { refuse: Response }.
export async function readRpc(request) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_RPC_BYTES) return { refuse: respond(failure(null, -32600, "Request too large"), 413) };
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return { refuse: respond(failure(null, -32700, "Parse error"), 400) };
  }
  const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const idOk = plain(msg) && (!Object.hasOwn(msg, "id") || typeof msg.id === "string" || typeof msg.id === "number");
  if (!idOk || msg.jsonrpc !== "2.0" || typeof msg.method !== "string" || (msg.params !== undefined && !plain(msg.params))) return { refuse: respond(failure(null, -32600, "Invalid request"), 400) };
  return { msg, id: msg.id, params: msg.params ?? {} };
}
