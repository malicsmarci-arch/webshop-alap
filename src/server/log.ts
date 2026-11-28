/**
 * Strukturált naplózás: telepített környezetben (NODE_ENV=production vagy LOG_FORMAT=json)
 * soronként egy JSON objektum a stdout/stderr-re – a Railway naplónézete a `level` és
 * `message` mezőt külön mezőként kezeli, a többi attribútum szűrhető.
 * Fejlesztésben olvasható, egysoros szöveg.
 *
 * Titkok és személyes adatok: a kulcsnév alapján (password, token, secret, cookie,
 * authorization, email) a mezőket kitakarjuk; a szabad szövegből (üzenet, hibaüzenet, stack) az URL-be
 * ágyazott jelszót, a Bearer/Basic fejlécet, a „password=…” párokat és az e-mail címet is. A túl mély
 * szerkezet helyére „[truncated]” kerül – nyers érték nem csúszhat át.
 * Nem `server-only`: a middleware és az instrumentation is használja.
 */
import { appEnv } from "@/config/runtime";

export type LogLevel = "debug" | "info" | "warn" | "error";
const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE = /pass(word)?|token|secret|cookie|authori[sz]ation|api[-_]?key|email|jwt/i;
const MAX_DEPTH = 4;

/**
 * Szabad szövegben (hibaüzenet, stack, naplóüzenet) előforduló titkok és személyes adatok kitakarása:
 * URL-be ágyazott hitelesítő adat, Bearer/Basic fejléc, „password=…”-szerű párok, e-mail cím.
 */
export function scrubText(s: string): string {
  return s
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s:@/]+:[^\s@/]+@/gi, "$1[redacted]@")
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/g, "$1 [redacted]")
    .replace(/\b((?:password|passwd|pwd|token|secret|api[-_]?key)\w*["']?\s*[=:]\s*["']?)[^\s"'&,;]+/gi, "$1[redacted]")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]");
}

export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (value === null || typeof value !== "object") return value;
  if (depth > MAX_DEPTH) return "[truncated]";
  if (value instanceof Error) {
    const out: Record<string, unknown> = { name: value.name, message: scrubText(value.message), stack: value.stack ? scrubText(value.stack.split("\n").slice(0, 6).join("\n")) : undefined };
    if ("code" in value && (typeof value.code === "string" || typeof value.code === "number")) out.code = value.code;
    if (value.cause !== undefined) out.cause = redact(value.cause, depth + 1);
    return out;
  }
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SENSITIVE.test(k) ? "[redacted]" : redact(v, depth + 1)]));
}

export function formatLog(level: LogLevel, message: string, fields: Record<string, unknown> = {}, env = process.env, now = new Date()): string {
  const json = env.LOG_FORMAT === "json" || (env.NODE_ENV === "production" && env.LOG_FORMAT !== "pretty");
  const safe = redact(fields) as Record<string, unknown>;
  message = scrubText(message);
  if (!json) {
    const extra = Object.keys(safe).length ? " " + JSON.stringify(safe) : "";
    return `${level.toUpperCase().padEnd(5)} ${message}${extra}`;
  }
  return JSON.stringify({
    level,
    message,
    time: now.toISOString(),
    service: "webshop-web",
    env: appEnv(env),
    release: env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 12) ?? env.APP_RELEASE ?? undefined,
    ...safe,
  });
}

function emit(level: LogLevel, message: string, fields?: Record<string, unknown>) {
  const min = (process.env.LOG_LEVEL as LogLevel | undefined) ?? (process.env.NODE_ENV === "production" ? "info" : "debug");
  if (ORDER[level] < (ORDER[min] ?? 20)) return;
  const line = formatLog(level, message, fields);
  // Edge futtatókörnyezetben nincs process.stdout – ott console (ugyanaz a JSON sor)
  const out = level === "error" || level === "warn" ? process.stderr : process.stdout;
  if (typeof out?.write === "function") out.write(line + "\n");
  else if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

export const log = {
  debug: (m: string, f?: Record<string, unknown>) => emit("debug", m, f),
  info: (m: string, f?: Record<string, unknown>) => emit("info", m, f),
  warn: (m: string, f?: Record<string, unknown>) => emit("warn", m, f),
  error: (m: string, f?: Record<string, unknown>) => emit("error", m, f),
};
