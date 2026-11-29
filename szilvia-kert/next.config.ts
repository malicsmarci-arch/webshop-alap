import type { NextConfig } from "next";

/** A biztonsági fejléceket futásidőben a middleware állítja be (src/server/security-headers.ts). */
const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["sharp", "@prisma/client"],
  async redirects() {
    return [{ source: "/kapcsolat", destination: "/ajanlatkeres", permanent: true }];
  },
};

export default nextConfig;
