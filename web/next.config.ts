import type { NextConfig } from "next";
import { staticHeaders } from "./src/server/security-headers.js";
import { LEGACY_REDIRECTS } from "./src/lib/app/routes.js";

// Heavy 3D assets never change in place (rename the file when you replace one), so browsers and the CDN
// can keep them for a year: repeat visits load the gauntlet + globe instantly.
const immutable = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const nextConfig: NextConfig = {
  // O1: the site area moved to /app/s/<id>; old links keep working.
  async redirects() {
    return [
      // Plan 8: the home address opens the product; the landing page lives at /about. Temporary, so the
      // choice can change without browsers having cached it.
      { source: "/", destination: "/app", permanent: false },
      { source: "/app/sites", destination: "/app", permanent: true },
      { source: "/app/sites/:id", destination: "/app/s/:id", permanent: true },
      // SaaS refine: the new canonical routes (src/lib/app/routes.js).
      ...LEGACY_REDIRECTS,
    ];
  },
  async headers() {
    return [
      { source: "/models/:path*", headers: immutable },
      { source: "/textures/:path*", headers: immutable },
      { source: "/vendor/:path*", headers: immutable },
      ...staticHeaders(),
      // A page request marked as a router prefetch that asks for no page data (never sent by a browser)
      // makes Next's renderer throw, and its error page loses the middleware's headers. Next hides
      // these request headers from middleware, so the error page is locked down here instead.
      {
        source: "/:path*",
        has: [{ type: "header" as const, key: "next-router-prefetch" }],
        missing: [{ type: "header" as const, key: "rsc" }],
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
};

export default nextConfig;
