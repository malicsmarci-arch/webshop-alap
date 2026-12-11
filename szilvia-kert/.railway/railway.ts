/**
 * Silvania kert – Railway Infrastructure as Code (staging).
 *
 * ÖNÁLLÓ Railway-projekt: a webshop-sablon projektjétől és a repó gyökerében lévő .railway/ mappától független.
 * Egyetlen szolgáltatás (`web`): az oldalnak nincs adatbázisa, kötete és e-mail-küldése.
 *  - nincs GitHub-forrás → nincs automatikus deploy; telepítés kézzel (docs/ELESITES.md);
 *  - titok nincs a fájlban: az előnézet jelszava `preserve()` – értékét a Railway-ben kell beállítani.
 */
import { defineRailway, preserve, project, service } from "railway/iac";

const REGION = "ams"; // EU West, Amszterdam
const ENVIRONMENTS = ["staging"] as const;

export default defineRailway((ctx) => {
  const env = ctx.environment ?? "";
  if (!(ENVIRONMENTS as readonly string[]).includes(env)) {
    throw new Error(`Ismeretlen Railway-környezet: "${env}". Ez a fájl egyelőre csak a "staging" környezetet kezeli – az éles környezet külön döntés.`);
  }

  const web = service("web", {
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: {
      healthcheckPath: "/api/health",
      healthcheckTimeout: 120,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
      // staging: alvó mód a költségek alacsonyan tartásához (az első kérés ébredéskor lassabb)
      sleepApplication: true,
      multiRegionConfig: { [REGION]: { numReplicas: 1 } },
      limitOverride: { containers: { cpu: 1, memoryBytes: 512 * 1024 ** 2 } },
    },
    env: {
      NODE_ENV: "production",
      LOG_LEVEL: "info",
      PUBLIC_INDEXING: "false",
      // A kanonikus cím a generált Railway-domain; a domain létrehozása UTÁN állítjuk be (a build ezt égeti be).
      SITE_URL: preserve(),
      PREVIEW_BASIC_AUTH: preserve(),
    },
  });

  return project("szilvia-kert-staging", { resources: [web] });
});
