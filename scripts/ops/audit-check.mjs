// Függőség-sérülékenységek ellenőrzése a `pnpm audit` alapján (hálózat kell, ezért nem része a verify-nak).
// Elbukik, ha magas/kritikus tétel nincs a security/audit-exceptions.json-ban, vagy egy kivétel lejárt.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { exceptions } = JSON.parse(readFileSync("security/audit-exceptions.json", "utf8"));
let raw;
try {
  raw = execFileSync("pnpm", ["audit", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
} catch (e) {
  raw = e.stdout; // a pnpm audit találat esetén 1-gyel lép ki
}
if (!raw) {
  console.error("✘ A pnpm audit nem adott eredményt (hálózat?).");
  process.exit(2);
}
const advisories = Object.values(JSON.parse(raw).advisories ?? {});
const today = new Date().toISOString().slice(0, 10);
const problems = [];
for (const a of advisories) {
  const ex = exceptions.find((e) => e.id === a.github_advisory_id && e.module === a.module_name);
  const line = `${a.severity.padEnd(8)} ${a.module_name} ${a.github_advisory_id} – ${a.title}`;
  if (ex && ex.reviewBy >= today) console.log(`ℹ kivétel (felülvizsgálat: ${ex.reviewBy}) ${line}`);
  else if (ex) problems.push(`lejárt kivétel (${ex.reviewBy}): ${line}`);
  else if (a.severity === "high" || a.severity === "critical") problems.push(`új tétel: ${line}`);
  else console.log(`⚠ nem blokkoló: ${line}`);
}
for (const e of exceptions) if (!advisories.some((a) => a.github_advisory_id === e.id)) console.log(`✔ már nem jelentkezik, a kivétel törölhető: ${e.id} (${e.module})`);
if (problems.length) {
  for (const p of problems) console.error(`✘ ${p}`);
  process.exit(1);
}
console.log(`✔ Függőség-audit: ${advisories.length} tétel, mind indokolt kivétel vagy nem blokkoló.`);
