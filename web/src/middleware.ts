// Sets a fresh nonce Content-Security-Policy on every page response. Next applies the nonce
// to its own scripts when it sees the CSP on the request; the root layout reads x-nonce.
// Static agent files, the runtime and assets skip this (they get headers from next.config.ts).
// - /app/* may read other sites (after consent); every other page talks to W3GENT alone.
// - /embed/:token gets frame-ancestors from the share's live view (the Worker re-reads the
//   provider's declaration on each load), and the view itself in a request header for the page.
import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, cspScope, isLocalHost } from "@/server/security-headers.js";
import { EMBED_HEADER, embedCsp, encodeView, fetchEmbedView } from "@/server/embed-headers.js";

export async function middleware(request: NextRequest) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...bytes));
  const localHost = isLocalHost(request.headers.get("host"));
  const path = request.nextUrl.pathname;
  const requestHeaders = new Headers(request.headers);
  // Only this middleware may say what an embed shows.
  requestHeaders.delete(EMBED_HEADER);
  let csp: string;
  const embed = path.match(/^\/embed\/([^/]+)$/);
  if (embed) {
    const view = await fetchEmbedView(embed[1]);
    const encoded = encodeView(view) ?? encodeView({ status: "unavailable" });
    requestHeaders.set(EMBED_HEADER, encoded as string);
    csp = embedCsp(nonce, view.status === "not_found" || view.status === "unavailable" ? null : view, { localHost, selfOrigin: request.nextUrl.origin });
  } else {
    csp = buildCsp(nonce, { localHost, scope: cspScope(path) });
  }
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  if (embed || path.startsWith("/report/") || path.startsWith("/d/")) response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

// Every page request, prefetch-marked ones too: a request header must never be able to skip the
// security headers, or hand the embed page a view this middleware did not write.
export const config = {
  matcher: [
    {
      source:
        "/((?!api/|_next/static|_next/image|favicon\\.ico|apple-icon\\.png|runtime/|bridge/|models/|textures/|vendor/|brand/|\\.well-known/|agent-manifest\\.json|agent-mcp\\.json|links\\.json|site-actions\\.js|w3gent\\.hocon|embed\\.js|watch-button\\.js|mcp$|a2a$|badge\\.svg|sw\\.js|w3gent/|[^/]+\\.network\\.json).*)",
    },
  ],
};
