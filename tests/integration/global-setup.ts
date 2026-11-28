import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { testDatabaseIssues } from "../../src/config/test-db";

/** Tesztadatbázis újraépítése (migráció + demó seed) a tesztfuttatás elején. */
export default function setup() {
  const env = Object.fromEntries(
    readFileSync(".env", "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }),
  );
  const url = process.env.TEST_DATABASE_URL ?? env.TEST_DATABASE_URL;
  const issues = testDatabaseIssues(url, { forbidden: [env.DATABASE_URL], allowRemote: process.env.ALLOW_REMOTE_TEST_DB === "1" });
  if (issues.length) throw new Error(`Az integrációs tesztek nem indulnak: ${issues.join(" ")}`);
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" }, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
