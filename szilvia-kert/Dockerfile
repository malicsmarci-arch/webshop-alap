# Silvania kert – éles image (Next.js standalone). Adatbázis és kötet NEM kell hozzá: az oldal statikus tartalom
# és egy kis szerver (biztonsági fejlécek, előnézet-védelem, képoptimalizálás).
# A SITE_URL és a NEXT_PUBLIC_* értékek a BUILD során égnek be a statikus oldalakba (canonical, sitemap).
FROM node:22-slim AS base
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# KÖTELEZŐ: a végleges https:// cím. Nélküle a build hibával megáll (next.config.ts).
ARG SITE_URL
ARG PUBLIC_INDEXING=false
ARG NEXT_PUBLIC_GA4_ID
ENV SITE_URL=$SITE_URL PUBLIC_INDEXING=$PUBLIC_INDEXING NEXT_PUBLIC_GA4_ID=$NEXT_PUBLIC_GA4_ID NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM base AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN useradd --system --uid 1001 app
COPY --from=build --chown=app /app/.next/standalone ./
COPY --from=build --chown=app /app/.next/static ./.next/static
COPY --from=build --chown=app /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
