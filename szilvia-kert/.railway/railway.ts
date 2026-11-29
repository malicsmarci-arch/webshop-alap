/**
 * Szilvia kertje – Railway Infrastructure as Code (staging).
 *
 * ÖNÁLLÓ Railway-projekt (`szilvia-kert`): a webshop-sablon projektjétől, adatbázisától és változóitól
 * teljesen független – a sablon Railway-konfigurációját (a repó gyökerében lévő .railway/) nem érinti.
 *
 * A sablon gyakorlatát követi:
 *  - nincs GitHub-forrás → nincs automatikus deploy; telepítés kézzel: `railway up` (docs/ELESITES.md);
 *  - titok nincs a fájlban: a titkos változók `preserve()` – értéküket a CLI adja (`railway variable set --stdin`);
 *  - a fotók a környezet saját, privát bucketjébe kerülnek (nem a konténer fájlrendszerébe).
 *
 * SDK: `railway` (devDependency) · CLI: `railway config plan` / `railway config apply`
 */
import { bucket, database, defineRailway, preserve, project, ref, service } from "railway/iac";

const REGION = "ams"; // EU West, Amszterdam
const POSTGRES_IMAGE = "ghcr.io/railwayapp-templates/postgres-ssl:18";
const ENVIRONMENTS = ["staging"] as const;

export default defineRailway((ctx) => {
  const env = ctx.environment ?? "";
  if (!(ENVIRONMENTS as readonly string[]).includes(env)) {
    throw new Error(`Ismeretlen Railway-környezet: "${env}". Ez a fájl egyelőre csak a "staging" környezetet kezeli – az éles környezet külön döntés.`);
  }

  const db = database("Postgres", "postgres", {
    image: POSTGRES_IMAGE,
    output: "DATABASE_URL",
    defaultMountPath: "/var/lib/postgresql/data",
    region: REGION,
  });
  const uploads = bucket("uploads", { region: REGION });

  const web = service("web", {
    // source szándékosan nincs megadva: nincs automatikus GitHub-deploy
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: {
      // az indulási parancs a Dockerfile-ban van: előbb a migrációk, utána a szerver
      healthcheckPath: "/api/health",
      healthcheckTimeout: 180,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
      // staging: alvó mód a költségek alacsonyan tartásához (az első kérés ébredéskor lassabb)
      sleepApplication: true,
      multiRegionConfig: { [REGION]: { numReplicas: 1 } },
      limitOverride: { containers: { cpu: 1, memoryBytes: 1024 ** 3 } },
    },
    env: {
      NODE_ENV: "production",
      LOG_LEVEL: "info",
      // az előnézet nem indexelhető, és jelszóval védett (PREVIEW_BASIC_AUTH)
      PUBLIC_INDEXING: "false",
      // A kanonikus cím a generált Railway-domain; a domain létrehozása UTÁN állítjuk be (a build ezt égeti be).
      SITE_URL: preserve(),
      DATABASE_URL: db.env.DATABASE_URL,
      // fotók: a környezet saját privát bucketje
      STORAGE_DRIVER: "s3",
      S3_ENDPOINT: ref(uploads, "ENDPOINT"),
      S3_BUCKET: ref(uploads, "BUCKET"),
      S3_REGION: ref(uploads, "REGION"),
      S3_ACCESS_KEY_ID: ref(uploads, "ACCESS_KEY_ID"),
      S3_SECRET_ACCESS_KEY: ref(uploads, "SECRET_ACCESS_KEY"),
      S3_FORCE_PATH_STYLE: "false",
      // a Railway edge az egyetlen proxy az alkalmazás előtt
      TRUSTED_PROXY_HOPS: "1",
      // stagingen nem megy ki valódi e-mail: a kérések az /admin felületen látszanak
      EMAIL_PROVIDER: "log",
      // --- titkok: értékük csak a Railway-ben ---
      SESSION_SECRET: preserve(),
      ADMIN_PASSWORD_HASH: preserve(),
      PREVIEW_BASIC_AUTH: preserve(),
    },
  });

  return project("szilvia-kert", { resources: [web, db, uploads] });
});
