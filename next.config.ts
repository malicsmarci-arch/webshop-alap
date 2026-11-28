import type { NextConfig } from "next";

/**
 * A biztonsági fejléceket (CSP, HSTS, noindex…) futásidőben a middleware állítja be
 * (src/config/security-headers.ts), így a telepítési környezet és nem a build dönt.
 * `output: "standalone"`: önálló Node-szerver a Docker image-hez (Railway).
 */
const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: false,
  serverExternalPackages: ["sharp", "@prisma/client", "bcryptjs"],
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;
