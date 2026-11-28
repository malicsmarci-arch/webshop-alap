/**
 * Helyi ellenőrzési folyamat (a fizetős GitHub Actions helyett).
 *
 *   pnpm verify            teljes: lint, típus, unit + integráció, éles build, E2E
 *   pnpm verify:quick      gyors: lint, típus, unit (adatbázis nélkül)
 *   pnpm verify --skip-e2e  E2E nélkül
 *   pnpm verify --docker    + a valódi Docker image staging-füsttesztje (pnpm smoke:docker; Docker démon kell)
 *
 * Minden lépés lefut (az első hiba után is), a végén összesítő jelentés készül a
 * pontos commitazonosítóval: `.verify/report.md` és `.verify/report.json` (gitignore-olt),
 * amely változtatás nélkül bemásolható a PR leírásába. Kilépési kód: 0 = minden zöld.
 * A jelentés csak tiszta munkafán érvényes egy commitra – piszkos munkafát jelez.
 */
import { spawn, execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

interface Step {
  key: string;
  name: string;
  cmd: string;
  env?: Record<string, string>;
  /** a kimenetből kinyert összesítő */
  summarize?: (out: string) => string;
}

const args = new Set(process.argv.slice(2));
const quick = args.has("--quick");
const skipE2E = quick || args.has("--skip-e2e");
const withDocker = !quick && args.has("--docker");

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const vitestSummary = (out: string) => {
  const files = strip(out).match(/Test Files\s+(.+?)\n/)?.[1]?.trim();
  const tests = strip(out).match(/\n\s+Tests\s+(.+?)\n/)?.[1]?.trim();
  return [tests && `tesztek: ${tests}`, files && `fájlok: ${files}`].filter(Boolean).join(" · ");
};
const playwrightSummary = (out: string) => {
  const o = strip(out);
  const parts = ["passed", "failed", "flaky", "skipped"].map((k) => o.match(new RegExp(`\\n\\s+(\\d+) ${k}`))?.[1] && `${o.match(new RegExp(`\\n\\s+(\\d+) ${k}`))![1]} ${k}`).filter(Boolean);
  return parts.join(", ");
};

const steps: Step[] = [
  { key: "lint", name: "Lint (ESLint)", cmd: "pnpm -s lint", summarize: (o) => (strip(o).match(/✖ .+/)?.[0] ?? "0 hiba, 0 figyelmeztetés") },
  { key: "typecheck", name: "Típusellenőrzés (tsc)", cmd: "pnpm -s typecheck", summarize: () => "0 hiba" },
  quick
    ? { key: "unit", name: "Unit tesztek", cmd: "pnpm -s exec vitest run --project unit", summarize: vitestSummary }
    : { key: "test", name: "Unit + integrációs tesztek (valós tesztadatbázis)", cmd: "pnpm -s exec vitest run", summarize: vitestSummary },
];
if (!quick)
  steps.push({
    key: "build",
    name: "Éles build (DEMO_MODE, külön build-könyvtár)",
    cmd: "pnpm -s exec next build",
    env: { DEMO_MODE: "true", NEXT_DIST_DIR: ".next-verify", NEXT_TELEMETRY_DISABLED: "1" },
    summarize: (o) => (/Compiled successfully/.test(strip(o)) ? `sikeres, ${strip(o).match(/\n[├└┌] [○ƒ●]/g)?.length ?? "?"} útvonal` : "hiba"),
  });
const smokeSummary = (o: string) => strip(o).match(/Docker staging füstteszt: (\d+\/\d+) rendben/)?.[1]?.concat(" ellenőrzés rendben") ?? "hiba";
if (withDocker) steps.push({ key: "docker", name: "Docker image staging-füstteszt (smoke:docker)", cmd: "pnpm -s smoke:docker", summarize: smokeSummary });
if (!skipE2E) steps.push({ key: "e2e", name: "E2E (Playwright: asztali + mobil, akadálymentesség)", cmd: "pnpm -s exec playwright test --trace off --reporter=line", summarize: playwrightSummary });

function sh(cmd: string): string {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

function run(step: Step): Promise<{ code: number; out: string; ms: number }> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(step.cmd, { shell: true, env: { ...process.env, FORCE_COLOR: "0", ...step.env } });
    let out = "";
    child.stdout.on("data", (d) => { out += d; process.stdout.write(d); });
    child.stderr.on("data", (d) => { out += d; process.stderr.write(d); });
    child.on("close", (code) => resolve({ code: code ?? 1, out, ms: Date.now() - t0 }));
  });
}

async function main() {
  const sha = sh("git rev-parse HEAD");
  const branch = sh("git rev-parse --abbrev-ref HEAD");
  const dirty = sh("git status --porcelain").length > 0;
  const started = new Date();
  const results: Array<{ key: string; name: string; ok: boolean; seconds: number; summary: string }> = [];

  console.log(`\n▶ verify – ${quick ? "gyors" : "teljes"} ellenőrzés · commit ${sha.slice(0, 12)}${dirty ? " (+ nem commitolt változások!)" : ""}\n`);
  for (const step of steps) {
    console.log(`\n━━ ${step.name} ━━ $ ${step.cmd}`);
    const r = await run(step);
    const ok = r.code === 0;
    results.push({ key: step.key, name: step.name, ok, seconds: Math.round(r.ms / 100) / 10, summary: (step.summarize?.(r.out) ?? "") || (ok ? "rendben" : "hiba") });
    console.log(`${ok ? "✔" : "✘"} ${step.name} (${Math.round(r.ms / 1000)} s)`);
  }

  const allOk = results.every((r) => r.ok);
  const env = { node: process.version, pnpm: sh("pnpm -v"), postgres: sh("psql --version") || "n/a", os: `${process.platform} ${sh("uname -r")}` };
  const md = [
    `### Helyi ellenőrzés (\`pnpm verify${quick ? ":quick" : `${skipE2E ? " --skip-e2e" : ""}${withDocker ? " --docker" : ""}`}\`) – ${allOk ? "✅ minden zöld" : "❌ HIBA"}`,
    "",
    `- **Commit:** \`${sha}\` (${branch})${dirty ? " ⚠️ **nem commitolt változásokkal futott – a jelentés nem erre a commitra érvényes**" : ""}`,
    `- **Időpont:** ${started.toISOString()} · Node ${env.node} · pnpm ${env.pnpm} · ${env.postgres}`,
    `- **Futtatás helye:** helyi fejlesztői környezet (GitHub Actions nélkül – lásd docs/CI.md)`,
    "",
    "| Lépés | Eredmény | Összesítő | Idő |",
    "|---|---|---|---|",
    ...results.map((r) => `| ${r.name} | ${r.ok ? "✅" : "❌"} | ${r.summary} | ${r.seconds} s |`),
    ...(skipE2E && !quick ? ["| E2E | ⏭️ kihagyva (`--skip-e2e`) | – | – |"] : []),
    "",
  ].join("\n");
  mkdirSync(".verify", { recursive: true });
  writeFileSync(".verify/report.md", md);
  writeFileSync(".verify/report.json", JSON.stringify({ sha, branch, dirty, startedAt: started.toISOString(), mode: quick ? "quick" : skipE2E ? "skip-e2e" : withDocker ? "full+docker" : "full", ok: allOk, env, results }, null, 2));
  console.log(`\n${md}\nJelentés: .verify/report.md`);
  process.exit(allOk ? 0 : 1);
}

void main();
