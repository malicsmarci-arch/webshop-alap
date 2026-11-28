# syntax=docker/dockerfile:1
#
# Webshop – reprodukálható production image (Railway: builder = DOCKERFILE, lásd .railway/railway.ts).
#   - rögzített alap image (node 22, Debian bookworm, digesttel) – Prisma: debian-openssl-3.0.x
#   - pnpm a lockfile alapján (--frozen-lockfile), a package.json packageManager verziójával
#   - Next.js standalone kimenet: csak a futáshoz szükséges fájlok kerülnek az image-be
#   - nem root felhasználó, tini PID 1 (jelek továbbítása, graceful shutdown)
#   - a build NEM igényel adatbázist és titkot; titkok kizárólag futásidejű környezeti változók
#
# Railway-kompatibilitás: a Railway buildere csak `--mount=type=cache`-t enged, ezért a Dockerfile
# NEM használ secret/ssh/bind mountot. TLS-t bontó proxy mögötti HELYI próbához a füstteszt egy csak
# helyben épített alapréteget ad át (`--build-arg NODE_IMAGE=…`, lásd scripts/ops/docker-smoke.ts).
#
# Helyi próba:  pnpm smoke:docker   (lásd docs/RAILWAY_DEPLOYMENT_RUNBOOK.md)

# node:22-bookworm-slim, rögzítve 2026-11-15 – frissítés: docker pull + új digest, majd pnpm verify --docker
ARG NODE_IMAGE=node:22-bookworm-slim@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee

# ---------------------------------------------------------------- alap
FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# openssl (Prisma motor), ca-certificates (kimenő TLS: S3, JWKS), tini (PID 1)
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates tini \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ---------------------------------------------------------------- függőségek
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && corepack install
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

# ---------------------------------------------------------------- build
FROM deps AS build
# Csak NYILVÁNOS, buildkor beégetett értékek (NEXT_PUBLIC_*). Titok itt soha.
ARG NEXT_PUBLIC_BRAND_NAME=MINTABOLT
ARG NEXT_PUBLIC_BRAND_DOMAIN=example.hu
ARG NEXT_PUBLIC_GA4_ID=
ENV NEXT_PUBLIC_BRAND_NAME=$NEXT_PUBLIC_BRAND_NAME \
    NEXT_PUBLIC_BRAND_DOMAIN=$NEXT_PUBLIC_BRAND_DOMAIN \
    NEXT_PUBLIC_GA4_ID=$NEXT_PUBLIC_GA4_ID
COPY . .
# a public/ mappa üres lehet – a Git üres mappát nem tárol, a runner-lépés viszont másolja
RUN mkdir -p public
RUN pnpm db:generate \
 && pnpm build \
 && node scripts/ops/bundle-ops.mjs

# ---------------------------------------------------------------- futtatás
FROM base AS runner
ENV NODE_ENV=production \
    PORT=8080 \
    HOSTNAME=0.0.0.0 \
    LOG_FORMAT=json
# Prisma CLI kizárólag a migrációkhoz (preDeploy); verzió = package.json prisma verzió
ARG PRISMA_VERSION=6.19.3
RUN npm install -g prisma@${PRISMA_VERSION} --omit=dev --no-fund --no-audit \
 && npm cache clean --force
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=build --chown=node:node /app/prisma/migrations ./prisma/migrations
COPY --from=build --chown=node:node /app/dist/ops ./dist/ops
COPY --chown=node:node docker/predeploy.sh ./docker/predeploy.sh
RUN mkdir -p /app/storage/uploads && chown -R node:node /app/storage
USER node
EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/ops/start.mjs"]
