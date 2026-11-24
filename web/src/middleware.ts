// Sets a fresh nonce Content-Security-Policy on every page response. Next applies the nonce
// to its own scripts when it sees the CSP on the request; the root layout reads x-nonce.
// Static agent files, the runtime and assets skip this (they get headers from next.config.ts).
import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, isLocalHost } from "@/server/security-headers.js";

export function middleware(request: NextRequest) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...bytes));
  const csp = buildCsp(nonce, { localHost: isLocalHost(request.headers.get("host")) });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source:
        "/((?!api/|_next/static|_next/image|favicon\.ico|apple-icon\.png|runtime/|bridge/|models/|textures/|vendor/|brand/|\.well-known/|agent-manifest\.json|agent-mcp\.json|links\.json|site-actions\.js|w3gent\.hocon|[^/]+\.network\.json).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
