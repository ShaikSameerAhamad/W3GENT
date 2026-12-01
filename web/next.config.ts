import type { NextConfig } from "next";
import { staticHeaders } from "./src/server/security-headers.js";

// Heavy 3D assets never change in place (rename the file when you replace one), so browsers and the CDN
// can keep them for a year: repeat visits load the gauntlet + globe instantly.
const immutable = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const nextConfig: NextConfig = {
  // O1: the site area moved to /app/s/<id>; old links keep working.
  async redirects() {
    return [
      { source: "/app/sites", destination: "/app", permanent: true },
      { source: "/app/sites/:id", destination: "/app/s/:id", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/models/:path*", headers: immutable },
      { source: "/textures/:path*", headers: immutable },
      { source: "/vendor/:path*", headers: immutable },
      ...staticHeaders(),
    ];
  },
};

export default nextConfig;
