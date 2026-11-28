/**
 * Prisma-kapcsolati URL → libpq (pg_dump / pg_restore / psql) URL.
 *
 * Csak a Prisma-specifikus paramétereket hagyjuk el; a libpq által értelmezett paraméterek –
 * különösen a TLS-beállítások (sslmode, sslrootcert, sslcert, sslkey) – megmaradnak, így a
 * mentés ugyanolyan biztonságos kapcsolaton megy, mint az alkalmazás.
 */
const PRISMA_ONLY = new Set(["schema", "connection_limit", "pool_timeout", "pgbouncer", "socket_timeout", "statement_cache_size", "sslaccept", "sslidentity", "sslpassword", "max_idle_connection_lifetime", "max_connection_lifetime", "single_use_connections"]);

export interface LibpqTarget {
  url: string;
  schema: string;
  database: string;
}

export function libpqUrl(prismaUrl: string): LibpqTarget {
  const u = new URL(prismaUrl);
  if (u.protocol !== "postgresql:" && u.protocol !== "postgres:") throw new Error("Nem PostgreSQL kapcsolati URL.");
  const schema = u.searchParams.get("schema") || "public";
  for (const k of [...u.searchParams.keys()]) if (PRISMA_ONLY.has(k)) u.searchParams.delete(k);
  return { url: u.toString(), schema, database: decodeURIComponent(u.pathname.replace(/^\//, "")) };
}

export function withDatabase(url: string, name: string): string {
  const u = new URL(url);
  u.pathname = `/${encodeURIComponent(name)}`;
  return u.toString();
}

export function redactUrl(url: string): string {
  const u = new URL(url);
  if (u.password) u.password = "***";
  return u.toString();
}

/** A pg_dump fő verziója legalább a szerveré kell legyen (régebbi kliens nem ment újabb szervert). */
export function clientServerIssue(clientVersion: string, serverVersionNum: number): string | null {
  const m = clientVersion.match(/(\d+)(?:\.(\d+))?/);
  if (!m) return "A pg_dump verziója nem állapítható meg.";
  const client = Number(m[1]);
  const server = Math.floor(serverVersionNum / 10000);
  return client < server ? `A pg_dump ${client}-es, a szerver ${server}-es: legalább PostgreSQL ${server} kliens kell (PG_BIN_DIR=/usr/lib/postgresql/${server}/bin).` : null;
}
