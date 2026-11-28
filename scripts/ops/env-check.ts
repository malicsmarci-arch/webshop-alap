/**
 * Telepítés előtti konfiguráció-ellenőrzés egy környezeti változó-fájlon, titkok kiírása nélkül.
 *
 *   pnpm env:check --file staging.env      (pl. a Railway „Raw Editor”-ból exportált változók)
 *   pnpm env:check                          (az aktuális folyamat környezete)
 *
 * Ugyanazt a szabálykészletet futtatja, mint a szerver induláskor (src/config/runtime.ts).
 * A fájlt nem tölti fel sehová, és nem írja ki az értékeket.
 */
import { readFileSync } from "node:fs";
import { appEnv, deploymentConfigIssues, type Env } from "../../src/config/runtime";

const i = process.argv.indexOf("--file");
let env: Env = process.env;
if (i > 0) {
  const raw = readFileSync(process.argv[i + 1], "utf8");
  env = { NODE_ENV: "production", ...Object.fromEntries(raw.split("\n").filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => { const k = l.indexOf("="); return [l.slice(0, k), l.slice(k + 1).trim().replace(/^"|"$/g, "")]; })) };
}
const issues = deploymentConfigIssues({ NODE_ENV: "production", ...env });
console.log(`Környezet: ${appEnv({ NODE_ENV: "production", ...env })}`);
if (issues.length) {
  console.log(`✘ ${issues.length} probléma:\n - ${issues.join("\n - ")}`);
  process.exit(1);
}
console.log("✔ A konfiguráció megfelel a telepítési szabályoknak (az értékek nem kerültek kiírásra).");
