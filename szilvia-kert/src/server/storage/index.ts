/**
 * Fájltárolás (privát feltöltések: az ajánlatkéréshez csatolt kertfotók).
 * A webshop-sablon tárolórétegéből átvéve, törléssel kiegészítve.
 *
 *  - local: helyi könyvtár (UPLOAD_DIR). Fejlesztéshez, illetve Railway-n csak csatolt
 *           volume-mal (a konfiguráció-ellenőrzés volume nélkül megtagadja az indulást).
 *  - s3:    S3-kompatibilis objektumtároló (Railway Storage Bucket, Cloudflare R2, Backblaze B2…),
 *           AWS SigV4 aláírással (aws4fetch). A bucket PRIVÁT: a fájlokat kizárólag az
 *           alkalmazás olvassa és adja ki jogosultság-ellenőrzés után (/api/admin/foto/[id]).
 *
 * A kulcs (storageKey) mindig szerveroldalon generált, véletlen, útvonal-bejárás ellen ellenőrzött.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { AwsClient } from "aws4fetch";
import { storageDriver, type Env } from "../env";

export interface ObjectStore {
  readonly driver: "local" | "s3";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

export function assertSafeKey(key: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,200}$/.test(key) || key.includes("..") || key.includes("//")) throw new Error("Érvénytelen tárolási kulcs.");
}

export function localStore(root: string): ObjectStore {
  const ROOT = path.resolve(root);
  const full = (key: string) => {
    assertSafeKey(key);
    const f = path.resolve(ROOT, key);
    if (!f.startsWith(ROOT + path.sep)) throw new Error("Érvénytelen tárolási kulcs.");
    return f;
  };
  return {
    driver: "local",
    async put(key, body) {
      const f = full(key);
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, body);
    },
    get: (key) => readFile(full(key)),
    delete: (key) => rm(full(key), { force: true }),
  };
}

export interface S3Config {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** true: https://endpoint/bucket/key (R2, MinIO); false: https://bucket.endpoint/key */
  forcePathStyle: boolean;
}

export function s3ConfigFrom(env: Env): S3Config {
  return {
    endpoint: (env.S3_ENDPOINT ?? "").replace(/\/$/, ""),
    bucket: env.S3_BUCKET ?? "",
    region: env.S3_REGION || "auto",
    accessKeyId: env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "",
    forcePathStyle: env.S3_FORCE_PATH_STYLE !== "false",
  };
}

export interface RawResponse {
  status: number;
  body: Buffer;
}
export type Transport = (url: string, method: string, headers: Headers, body?: Buffer) => Promise<RawResponse>;

/**
 * HTTP-küldés a Node beépített kliensével, EXPLICIT Content-Length-tel. Szándékosan nem a globális
 * fetch: a Next.js szerveroldali fetch-burka a törzset streamként, darabolva (Transfer-Encoding: chunked)
 * küldi, amire a Railway Bucket (és több S3-szolgáltató) 411 Length Required-del válaszol.
 */
export const nodeTransport: Transport = (url, method, headers, body) =>
  new Promise((resolve, reject) => {
    const u = new URL(url);
    const h: Record<string, string> = {};
    headers.forEach((v, k) => (h[k] = v));
    h["content-length"] = String(body?.length ?? 0);
    const req = (u.protocol === "https:" ? httpsRequest : httpRequest)(u, { method, headers: h, timeout: 30_000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("Objektumtároló időtúllépés.")));
    req.on("error", reject);
    req.end(body);
  });

export function s3Store(cfg: S3Config, transport: Transport = nodeTransport): ObjectStore {
  const client = new AwsClient({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: "s3" });
  const url = (key: string) => {
    assertSafeKey(key);
    const k = key.split("/").map(encodeURIComponent).join("/");
    if (cfg.forcePathStyle) return `${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${k}`;
    const u = new URL(cfg.endpoint);
    return `${u.protocol}//${cfg.bucket}.${u.host}/${k}`;
  };
  const send = async (method: "PUT" | "GET" | "DELETE", key: string, body?: Buffer, contentType?: string) => {
    // a tartalom SHA-256 hash-e is az aláírás része (integritás: a tároló a sérült feltöltést elutasítja)
    const headers: Record<string, string> = { "x-amz-content-sha256": createHash("sha256").update(body ?? Buffer.alloc(0)).digest("hex") };
    if (contentType) headers["content-type"] = contentType;
    const signed = await client.sign(url(key), { method, body: body ? new Uint8Array(body) : undefined, headers });
    const res = await transport(signed.url, method, signed.headers, body);
    if (res.status < 200 || res.status >= 300) throw new Error(`Objektumtároló hiba (${method} ${res.status}).`);
    return res;
  };
  return {
    driver: "s3",
    async put(key, body, contentType) {
      await send("PUT", key, body, contentType);
    },
    async get(key) {
      return (await send("GET", key)).body;
    },
    async delete(key) {
      await send("DELETE", key);
    },
  };
}

let cached: ObjectStore | null = null;
export function objectStore(env: Env = process.env): ObjectStore {
  if (cached) return cached;
  const d = storageDriver(env);
  if (d === "invalid") throw new Error("STORAGE_DRIVER érvénytelen (local | s3).");
  cached = d === "s3" ? s3Store(s3ConfigFrom(env)) : localStore(env.UPLOAD_DIR ?? "./storage/uploads");
  return cached;
}
