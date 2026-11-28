import { readFileSync } from "node:fs";
import { testDatabaseIssues } from "@/config/test-db";

// A tesztek MINDIG a tesztadatbázison futnak.
const env = Object.fromEntries(
  readFileSync(".env", "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }),
);
const testUrl = process.env.TEST_DATABASE_URL ?? env.TEST_DATABASE_URL;
const issues = testDatabaseIssues(testUrl, { forbidden: [env.DATABASE_URL], allowRemote: process.env.ALLOW_REMOTE_TEST_DB === "1" });
if (issues.length) throw new Error(`Az integrációs tesztek nem indulnak: ${issues.join(" ")}`);
process.env.DATABASE_URL = testUrl;
process.env.SESSION_SECRET ??= env.SESSION_SECRET ?? "test-secret";
process.env.PAYMENT_WEBHOOK_SECRET ??= env.PAYMENT_WEBHOOK_SECRET ?? "test-webhook";
