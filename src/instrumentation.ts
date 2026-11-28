/**
 * Next.js instrumentation belépési pont. A Node-specifikus logika külön modulban van, hogy az
 * Edge-fordításba ne kerüljön (a `process.env.NEXT_RUNTIME` feltételt a bundler statikusan értékeli).
 * Részletek: src/instrumentation-node.ts
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerNode } = await import("./instrumentation-node");
    await registerNode();
  }
}
