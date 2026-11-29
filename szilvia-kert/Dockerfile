# Szilvia kertje – éles image (Next.js standalone). Bármely Docker-t futtató tárhelyre telepíthető (pl. Railway).
# A SITE_URL és a NEXT_PUBLIC_* értékek a BUILD során égnek be a statikus oldalakba (canonical, sitemap).
FROM node:22-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile
COPY . .
# KÖTELEZŐ: a végleges https:// cím. Nélküle a build hibával megáll (next.config.ts).
ARG SITE_URL
ARG PUBLIC_INDEXING=false
ARG NEXT_PUBLIC_GA4_ID
ARG NEXT_PUBLIC_SITE_PHONE
ARG NEXT_PUBLIC_SITE_EMAIL
ENV SITE_URL=$SITE_URL PUBLIC_INDEXING=$PUBLIC_INDEXING NEXT_PUBLIC_GA4_ID=$NEXT_PUBLIC_GA4_ID NEXT_PUBLIC_SITE_PHONE=$NEXT_PUBLIC_SITE_PHONE NEXT_PUBLIC_SITE_EMAIL=$NEXT_PUBLIC_SITE_EMAIL NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM base AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN npm install -g prisma@6.19.3 && useradd --system --uid 1001 app && mkdir -p /data/uploads && chown -R app /data
COPY --from=build --chown=app /app/.next/standalone ./
COPY --from=build --chown=app /app/.next/static ./.next/static
COPY --from=build --chown=app /app/public ./public
COPY --from=build --chown=app /app/prisma ./prisma
USER app
ENV UPLOAD_DIR=/data/uploads
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# induláskor a függőben lévő adatbázis-migrációk futnak le, utána indul a szerver
CMD ["sh", "-c", "prisma migrate deploy && node server.js"]
