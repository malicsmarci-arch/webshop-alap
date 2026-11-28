/**
 * Webshop – Railway Infrastructure as Code (az EGYETLEN Railway-konfiguráció; a korábbi
 * railway.json / Config as Code kivezetve – a Railway 2026-12-01-től nem olvassa).
 *
 * Hivatalos referencia: https://docs.railway.com/infrastructure-as-code/reference
 * SDK: `railway` (devDependency, rögzített verzió) · CLI: `railway config plan` / `railway config apply`
 *
 * Egy Railway projekt (`webshop`), két ELKÜLÖNÍTETT környezet:
 *   staging     – most: demóadat, mock integrációk, kötelező hozzáférés-kapu
 *   production  – később, külön jóváhagyással (a fájl addig nem alkalmazható rá, lásd lent)
 * A Railway-környezetenként külön privát hálózatot, változókat, adatbázist és bucket-példányt ad.
 *
 * Biztonsági döntések ebben a fájlban:
 *  - NINCS `source` (GitHub-kapcsolat): így automatikus GitHub-deploy nem jöhet létre. Telepítés
 *    kizárólag kézzel, ellenőrzött, tiszta munkafás commitról: `railway up` (lásd runbook).
 *  - Titok NEM szerepel a fájlban: a titkos változók `sealedSecret()` – a Railway-ben beállított érték
 *    megmarad, és sealed lesz (az IaC nem írja felül és nem törli); nem titkos, de kézi értékek: `preserve()`.
 *  - Ismeretlen környezetre a kiértékelés hibát dob; production `plan` és `apply` csak kifejezett
 *    engedéllyel (IAC_PRODUCTION_APPROVED=approved). Az alkalmazás maga is megtagadja a production
 *    indulást PRODUCTION_LAUNCH_APPROVED=true és integrált valódi szolgáltatók nélkül.
 *  - Nincs nyilvános domain a fájlban (a generált Railway-domain amúgy sem része az IaC-nek).
 */
import { bucket, database, defineRailway, preserve, project, ref, service } from "railway/iac";

const REGION = "ams"; // EU West Metal, Amszterdam (a Railway így tárolja; dokumentációs azonosító: europe-west4-drams3a)
/**
 * Titkos változó: a Railway-ben már beállított értéket megtartja (`preserveExisting`) és SEALED-re
 * állítja – az érték így a felületen és API-n sem olvasható vissza, környezetduplikáláskor sem másolódik.
 * Érték a fájlban soha nincs; a titkot a CLI `railway variable set --stdin` paranccsal kapja.
 */
// A titkok sealed változók a Railway-ben (az első apply sealed helyőrzőként hozta létre őket, értéküket a CLI
// `railway variable set --stdin` adta). Az IaC `preserve()`-vel csak megtartja őket – értéket soha nem ír.
const sealedSecret = () => preserve();
/** Az outbox-futtató ütemezése (UTC): 15 percenként. */
export const OUTBOX_CRON = "*/15 * * * *";
/** A staging kanonikus címe (Cloudflare DNS: CNAME, „DNS only” → Railway custom domain). */
export const STAGING_URL = "https://staging.example.hu";
// A Railway az adatbázist a saját sablonjából hozza létre (PostgreSQL 18). A teljes teszt- és E2E-készlet
// PostgreSQL 18.7-en is zöld (2026-11-15); a fájl a tényleges, futó image-et rögzíti, hogy ne legyen eltérés.
const POSTGRES_IMAGE = "ghcr.io/railwayapp-templates/postgres-ssl:18";
const BUCKET_REGION = "ams"; // a bucket régiója létrehozás után NEM módosítható
const ENVIRONMENTS = ["staging", "production"] as const;

export default defineRailway((ctx) => {
  const env = ctx.environment ?? "";
  if (!(ENVIRONMENTS as readonly string[]).includes(env)) {
    throw new Error(`Ismeretlen Railway-környezet: "${env}". Csak "staging" vagy "production" kezelhető ezzel a fájllal.`);
  }
  const production = env === "production";
  // A production kiértékelése (plan ÉS apply) is tiltott kifejezett engedély nélkül: az apply belső
  // plan-lépése nem kerülheti meg a tiltást, mert a fájl a `ctx.command` értékétől függetlenül hibát dob.
  if (production && process.env.IAC_PRODUCTION_APPROVED !== "approved") {
    throw new Error("A production környezet kezelése külön jóváhagyáshoz kötött (IAC_PRODUCTION_APPROVED=approved).");
  }

  // Régió: EU, a web mellett.
  const db = database("Postgres", "postgres", {
    image: POSTGRES_IMAGE,
    output: "DATABASE_URL",
    defaultMountPath: "/var/lib/postgresql/data",
    region: REGION,
  });
  const uploads = bucket("uploads", { region: BUCKET_REGION });

  const web = service("web", {
    // source szándékosan nincs megadva – lásd a fejléc-kommentet
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile",
    },
    deploy: {
      startCommand: "node dist/ops/start.mjs",
      // migráció az új verzió élesítése ELŐTT; hibánál a telepítés megszakad, a régi verzió fut tovább
      preDeployCommand: ["sh docker/predeploy.sh"],
      // külső időkorlát (a predeploy.sh belső korlátja MIGRATE_TIMEOUT_SECONDS=300 + seed)
      preDeployTimeoutSeconds: 900,
      healthcheckPath: "/api/health",
      healthcheckTimeout: 120,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
      // SIGTERM után ennyi idő a folyamatban lévő kérések befejezésére (az alkalmazás 25 s után maga kilép)
      drainingSeconds: 30,
      overlapSeconds: 10,
      // staging: Serverless (alvó mód) – a workspace 10 USD-s hard limitje alatt maradáshoz;
      // az első kérés ébredéskor lassú (hidegindítás) lehet. Production: mindig fut.
      sleepApplication: !production,
      multiRegionConfig: { [REGION]: { numReplicas: 1 } }, // 1 példány, EU (Amszterdam)
      limitOverride: { containers: { cpu: production ? 2 : 1, memoryBytes: (production ? 2 : 1) * 1024 ** 3 } },
    },
    env: {
      // --- környezet (nem titok) ---
      APP_ENV: env,
      ...(production ? {} : { DEMO_MODE: "true" }),
      NODE_ENV: "production",
      LOG_LEVEL: "info",
      PUBLIC_INDEXING: "false",
      // kanonikus cím: staging 2. fázis óta a saját domain (Cloudflare DNS → Railway custom domain);
      // a generált *.up.railway.app cím is elérhető marad, ugyanazzal a hozzáférés-kapuval.
      APP_URL: production ? "https://example.hu" : STAGING_URL,
      // --- adatbázis: privát hálózat, ugyanannak a környezetnek a Postgres-e ---
      DATABASE_URL: db.env.DATABASE_URL,
      // --- fájltárolás: a környezet saját, privát bucketje (virtual-hosted stílus) ---
      STORAGE_DRIVER: "s3",
      S3_ENDPOINT: ref(uploads, "ENDPOINT"),
      S3_BUCKET: ref(uploads, "BUCKET"),
      S3_REGION: ref(uploads, "REGION"),
      S3_ACCESS_KEY_ID: ref(uploads, "ACCESS_KEY_ID"),
      S3_SECRET_ACCESS_KEY: ref(uploads, "SECRET_ACCESS_KEY"),
      S3_FORCE_PATH_STYLE: "false",
      // --- titkok: értékük csak a Railway-ben (sealed), környezetenként KÜLÖN generálva ---
      SESSION_SECRET: sealedSecret(),
      PAYMENT_WEBHOOK_SECRET: sealedSecret(),
      // munkatársi kétlépcsős belépés: a TOTP-titkok titkosító kulcsa (önálló titok)
      MFA_ENCRYPTION_KEY: sealedSecret(),
      ...(production
        ? {
            // production: valódi szolgáltatók – a szerződések után, külön jóváhagyással
            PRODUCTION_LAUNCH_APPROVED: preserve(),
            PAYMENT_PROVIDER: preserve(),
            INVOICING_PROVIDER: preserve(),
            EMAIL_PROVIDER: preserve(),
          }
        : {
            // staging: KIZÁRÓLAG mock – más érték esetén a szerver el sem indul
            PAYMENT_PROVIDER: "mock",
            INVOICING_PROVIDER: "mock",
            EMAIL_PROVIDER: "dev-outbox",
            // hozzáférés-kapu: Basic Auth (a tulajdonos döntése: Cloudflare Access/Zero Trust egyelőre nincs).
            STAGING_ACCESS_MODE: "basic",
            // Cloudflare-proxy mögött a valódi kliens-IP; csak Cloudflare-edge küldőtől elfogadva (rate-limit.ts)
            CLIENT_IP_HEADER: "cf-connecting-ip",
            STAGING_BASIC_AUTH: sealedSecret(),
            // demóadat: csak üres adatbázisra, saját jelszóval
            ALLOW_DEMO_SEED: "true",
            SEED_DEMO_IF_EMPTY: "true",
            DEMO_ACCOUNT_PASSWORD: sealedSecret(),
            // a demó munkatársi fiókok 2FA-titkainak forrása (élő tesztekhez; csak demó adatbázison használt)
            DEMO_MFA_SEED: sealedSecret(),
            // tulajdonosi döntés (2026-11-22): a munkatársi 2FA nem kötelező, a demófiókokon kikapcsolva
            DEMO_MFA_MODE: "off",
          }),
    },
  });

  // Ütemezett háttérfuttató: a függő fizetés utáni feladatok (számla, visszaigazoló e-mail) pótlása.
  // Ugyanabból az image-ből, cron szerint indul, lefut és kilép (nincs publikus domain, nincs migráció –
  // a sémát a web preDeploy-a kezeli). Költség: futásonként néhány másodperc.
  const outbox = service("outbox", {
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile",
    },
    deploy: {
      startCommand: "node dist/ops/outbox-run.mjs",
      cronSchedule: OUTBOX_CRON,
      restartPolicyType: "NEVER",
      multiRegionConfig: { [REGION]: { numReplicas: 1 } },
      limitOverride: { containers: { cpu: 1, memoryBytes: 512 * 1024 ** 2 } },
    },
    env: {
      APP_ENV: env,
      ...(production ? {} : { DEMO_MODE: "true" }),
      NODE_ENV: "production",
      LOG_LEVEL: "info",
      DATABASE_URL: db.env.DATABASE_URL,
      // a levelek linkjei a web kanonikus címére mutatnak
      APP_URL: production ? "https://example.hu" : STAGING_URL,
      // tartalék (az outbox-run.ts csak APP_URL hiányában használja); megtartva, hogy az IaC ne töröljön változót
      ...(production ? {} : { WEB_PUBLIC_DOMAIN: ref(web, "RAILWAY_PUBLIC_DOMAIN") }),
      ...(production
        ? {
            PRODUCTION_LAUNCH_APPROVED: preserve(),
            PAYMENT_PROVIDER: preserve(),
            INVOICING_PROVIDER: preserve(),
            EMAIL_PROVIDER: preserve(),
          }
        : { PAYMENT_PROVIDER: "mock", INVOICING_PROVIDER: "mock", EMAIL_PROVIDER: "dev-outbox" }),
    },
  });

  return project("webshop", {
    resources: [web, outbox, db, uploads],
  });
});
