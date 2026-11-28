import { describe, expect, it, afterAll } from "vitest";
import { createServer, type IncomingMessage } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { assertSafeKey, localStore, s3Store } from "./index";

describe("tárolási kulcsok", () => {
  it("útvonal-bejárás és furcsa kulcsok tiltva", () => {
    for (const k of ["../etc/passwd", "a/../../b", "/abs", "a//b", "", "a\\b", "a b"]) expect(() => assertSafeKey(k), k).toThrow();
    expect(() => assertSafeKey("2026-11/0123abcd.webp")).not.toThrow();
  });
});

describe("helyi tárolás", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ws-store-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it("írás-olvasás, könyvtáron kívülre nem ír", async () => {
    const s = localStore(dir);
    await s.put("2026-11/a.webp", Buffer.from("kep"), "image/webp");
    expect((await s.get("2026-11/a.webp")).toString()).toBe("kep");
    await expect(s.put("../kint.webp", Buffer.from("x"), "image/webp")).rejects.toThrow();
  });
});

describe("S3-kompatibilis tárolás (aws4fetch, SigV4)", () => {
  it("aláírt PUT/GET a helyes útvonalra (path-style), hibakód → kivétel", async () => {
    const store = new Map<string, Buffer>();
    const seen: Array<{ method: string; url: string; auth: string; sha: string; len: string; te: string }> = [];
    const server = createServer(async (req: IncomingMessage, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      seen.push({ method: req.method!, url: req.url!, auth: String(req.headers.authorization ?? ""), sha: String(req.headers["x-amz-content-sha256"] ?? ""), len: String(req.headers["content-length"] ?? ""), te: String(req.headers["transfer-encoding"] ?? "") });
      // mint a Railway Bucket: ismert hossz nélküli (darabolt) feltöltés → 411
      if (req.method === "PUT" && !req.headers["content-length"]) { res.statusCode = 411; return res.end(); }
      if (!String(req.headers.authorization).startsWith("AWS4-HMAC-SHA256 Credential=AKIDTEST/")) { res.statusCode = 403; return res.end(); }
      if (req.method === "PUT") { store.set(req.url!, Buffer.concat(chunks)); res.statusCode = 200; return res.end(); }
      const b = store.get(req.url!);
      if (!b) { res.statusCode = 404; return res.end(); }
      res.end(b);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    try {
      const s3 = s3Store({ endpoint: `http://127.0.0.1:${port}`, bucket: "webshop-uploads", region: "auto", accessKeyId: "AKIDTEST", secretAccessKey: "titok", forcePathStyle: true });
      await s3.put("2026-11/abc.webp", Buffer.from("WEBPDATA"), "image/webp");
      expect((await s3.get("2026-11/abc.webp")).toString()).toBe("WEBPDATA");
      expect(seen[0]).toMatchObject({ method: "PUT", url: "/webshop-uploads/2026-11/abc.webp" });
      expect(seen[0].auth).toMatch(/SignedHeaders=.*host/);
      expect(seen[0].sha).toMatch(/^[a-f0-9]{64}$/);
      expect(seen[0].len).toBe("8"); // Content-Length megvan (élő staging-hiba regressziós tesztje)
      expect(seen[0].te).toBe(""); // nincs darabolt átvitel
      await expect(s3.get("2026-11/nincs.webp")).rejects.toThrow(/404/);
      const bad = s3Store({ endpoint: `http://127.0.0.1:${port}`, bucket: "webshop-uploads", region: "auto", accessKeyId: "MASIK", secretAccessKey: "x", forcePathStyle: true });
      await expect(bad.put("a.webp", Buffer.from("x"), "image/webp")).rejects.toThrow(/403/);
    } finally {
      server.close();
    }
  });
});
