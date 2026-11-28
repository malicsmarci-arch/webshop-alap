#!/bin/sh
# Railway pre-deploy parancs (.railway/railway.ts → deploy.preDeployCommand) – az új verzió élesítése
# ELŐTT, külön konténerben fut. Nem nulla kilépési kód esetén a telepítés megszakad, a korábbi verzió
# fut tovább (a Railway nem próbálja újra).
#
#  1. APP_ENV és DATABASE_URL nélkül nem migrálunk.
#  2. `prisma migrate deploy`: csak a még nem alkalmazott, verziózott migrációk. Nem töröl, nem generál,
#     nem reset-el, hibás migrációt NEM old fel automatikusan (P3009 → kézi döntés, lásd runbook).
#     Párhuzamos futás ellen a Prisma advisory lockot használ.
#  3. Időkorlátok:
#     - adatbázis-oldali: lock_timeout (alapértelmezés 15 s) és statement_timeout (120 s) a migrációs
#       kapcsolatra – egy zárra váró DDL nem blokkolja az éles forgalmat, és nem fut le „később”;
#     - folyamat-szintű: MIGRATE_TIMEOUT_SECONDS (300 s), a Railway preDeployTimeoutSeconds (900 s) alatt.
#  4. Csak stagingben, kifejezett engedéllyel: demó seed TELJESEN ÜRES adatbázisra (--if-empty).
#     Részben feltöltött adatbázist nem töröl – hibát jelez (nincs automatikus destruktív lépés).
set -eu

PRISMA_BIN="${PRISMA_BIN:-prisma}"
PRISMA_SCHEMA_PATH="${PRISMA_SCHEMA_PATH:-prisma/schema.prisma}"
SEED_BIN="${SEED_BIN:-node dist/ops/seed.mjs}"
MIGRATE_TIMEOUT_SECONDS="${MIGRATE_TIMEOUT_SECONDS:-300}"
MIGRATE_LOCK_TIMEOUT="${MIGRATE_LOCK_TIMEOUT:-15s}"
MIGRATE_STATEMENT_TIMEOUT="${MIGRATE_STATEMENT_TIMEOUT:-120s}"

log() { printf '{"level":"%s","message":"%s","service":"webshop-predeploy","env":"%s"}\n' "$1" "$2" "${APP_ENV:-unset}"; }

case "${APP_ENV:-}" in
  staging|production) ;;
  *) log error "APP_ENV must be staging or production - refusing to migrate"; exit 1 ;;
esac
[ -n "${DATABASE_URL:-}" ] || { log error "DATABASE_URL missing"; exit 1; }
# a Railway-környezet neve és az APP_ENV egyezzen (pl. stagingből szinkronizált/másolt konfiguráció)
if [ -n "${RAILWAY_ENVIRONMENT_NAME:-}" ] && [ "$RAILWAY_ENVIRONMENT_NAME" != "$APP_ENV" ]; then
  log error "APP_ENV does not match the Railway environment name - refusing to migrate"; exit 1
fi
# production adatbázisát csak kifejezett élesítési jóváhagyás után migráljuk
if [ "$APP_ENV" = "production" ] && [ "${PRODUCTION_LAUNCH_APPROVED:-}" != "true" ]; then
  log error "production launch not approved (PRODUCTION_LAUNCH_APPROVED) - refusing to migrate"; exit 1
fi

# adatbázis-oldali időkorlátok a migrációs kapcsolatra (Postgres `options` kapcsolati paraméter)
case "$DATABASE_URL" in
  *options=*) MIGRATE_URL="$DATABASE_URL" ;;
  *\?*) MIGRATE_URL="${DATABASE_URL}&options=-c%20lock_timeout%3D${MIGRATE_LOCK_TIMEOUT}%20-c%20statement_timeout%3D${MIGRATE_STATEMENT_TIMEOUT}" ;;
  *) MIGRATE_URL="${DATABASE_URL}?options=-c%20lock_timeout%3D${MIGRATE_LOCK_TIMEOUT}%20-c%20statement_timeout%3D${MIGRATE_STATEMENT_TIMEOUT}" ;;
esac

log info "prisma migrate deploy: start (timeout ${MIGRATE_TIMEOUT_SECONDS}s, lock_timeout ${MIGRATE_LOCK_TIMEOUT}, statement_timeout ${MIGRATE_STATEMENT_TIMEOUT})"
set +e
DATABASE_URL="$MIGRATE_URL" timeout --signal=TERM --kill-after=15 "$MIGRATE_TIMEOUT_SECONDS" \
  $PRISMA_BIN migrate deploy --schema="$PRISMA_SCHEMA_PATH"
code=$?
set -e
if [ "$code" -ne 0 ]; then
  if [ "$code" -eq 124 ] || [ "$code" -eq 137 ]; then
    log error "prisma migrate deploy: timed out after ${MIGRATE_TIMEOUT_SECONDS}s - deployment aborted, previous version keeps running"
  else
    log error "prisma migrate deploy: failed (exit $code) - deployment aborted, previous version keeps running; see runbook: failed migration"
  fi
  exit "$code"
fi
log info "prisma migrate deploy: done"

if [ "$APP_ENV" = "staging" ] && [ "${SEED_DEMO_IF_EMPTY:-false}" = "true" ]; then
  log info "demo seed (--if-empty): start"
  ALLOW_DEMO_SEED=true $SEED_BIN --if-empty
  log info "demo seed (--if-empty): done"
  # demó munkatársak második faktora (idempotens; csak demó adatbázison, csak demó fiókokra):
  # DEMO_MFA_MODE=off → kikapcsolva (tulajdonosi döntés), különben DEMO_MFA_SEED esetén beállítva
  if [ "${DEMO_MFA_MODE:-}" = "off" ]; then
    ALLOW_DEMO_SEED=true $SEED_BIN --reset-demo-mfa
  elif [ -n "${DEMO_MFA_SEED:-}" ]; then
    ALLOW_DEMO_SEED=true $SEED_BIN --provision-demo-mfa
  fi
fi
