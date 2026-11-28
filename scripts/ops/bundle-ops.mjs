// Az üzemeltetési szkriptek (demó seed) önálló JS-be csomagolása a Docker image-hez:
// a futtató image-ben nincs tsx / TypeScript, csak node + a standalone node_modules.
import { build } from "esbuild";

await build({
  entryPoints: { seed: "prisma/seed.ts", start: "scripts/ops/start.ts", "outbox-run": "scripts/ops/outbox-run.ts" },
  outdir: "dist/ops",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  outExtension: { ".js": ".mjs" },
  // natív / motorral rendelkező csomagok a standalone node_modules-ból töltődnek
  external: ["@prisma/client", ".prisma/client", "bcryptjs", "../../server.js"],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  // a "server-only" csak a Next.js kliens-bundle ellen véd; a háttérfuttatóban üres modul
  alias: { "@": "./src", "server-only": "./scripts/ops/server-only-stub.ts" },
  logLevel: "info",
});
