# Railway Infrastructure as Code – webshop

A Railway-konfiguráció **egyetlen forrása** a `railway.ts` (Railway IaC, TypeScript, `railway` SDK –
rögzített verzió a `package.json`-ban). A korábbi `railway.json` (Config as Code) kivezetve; a Railway
2026-12-01-től nem olvassa. A Railway telepítéskor **nem** olvassa ezt a könyvtárat – a változásokat a
CLI alkalmazza, csak megerősítés után.

```bash
railway link                # projekt: webshop · környezet: staging
railway config plan         # csak olvas – mutatja a tervezett változásokat
railway config apply        # a plan megerősítése után alkalmaz (törlés külön jelölve)
```

- Környezetek: `staging` (most) és `production` (később). Productionre az `apply` csak
  `IAC_PRODUCTION_APPROVED=approved` mellett fut – a `plan` mindig futtatható.
- Nincs GitHub-forrás → automatikus GitHub-deploy nincs. Telepítés: `railway up` ellenőrzött commitról.
- Titok nincs a fájlban: a titkos változók `preserve()` értékűek (sealed változó a Railway-ben).
- Helyi ellenőrzés: `pnpm verify` (benne: `src/config/railway-iac.test.ts` – a fájl kiértékelése az SDK-val).

Részletek: [docs/RAILWAY_DEPLOYMENT_RUNBOOK.md](../docs/RAILWAY_DEPLOYMENT_RUNBOOK.md)
