import { execSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";

/** Tesztadatbázis migrálása és ürítése, tesztképek előállítása. */
export default async function globalSetup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://szilvia:szilvia_dev@localhost:5432/szilvia_kert_test";
  if (!/test/.test(url)) throw new Error("A TEST_DATABASE_URL nevében szerepelnie kell a „test” szónak – éles adatbázist nem ürítünk.");
  execSync("pnpm exec prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  execSync(`pnpm exec prisma db execute --stdin --url "${url}"`, { input: 'TRUNCATE "QuotePhoto", "QuoteRequest", "RateLimitBucket", "SiteEvent", "AdminSession" CASCADE;', stdio: ["pipe", "pipe", "pipe"] });
  rmSync("storage/e2e-uploads", { recursive: true, force: true });
  mkdirSync("tests/fixtures", { recursive: true });
  // nagy „telefonos” fotó (a böngészőnek kell kicsinyítenie), egy kisebb, és egy képnek álcázott szövegfájl
  const noise = Buffer.alloc(3000 * 2250 * 3);
  for (let i = 0; i < noise.length; i += 7) noise[i] = (i * 31) % 255;
  await sharp(noise, { raw: { width: 3000, height: 2250, channels: 3 } }).jpeg({ quality: 90 }).withExif({ IFD0: { ImageDescription: "titkos-exif" } }).toFile("tests/fixtures/kert-nagy.jpg");
  await sharp({ create: { width: 800, height: 600, channels: 3, background: "#4f8a3a" } }).png().toFile("tests/fixtures/kert-kicsi.png");
  writeFileSync("tests/fixtures/nem-kep.jpg", "<html><script>alert(1)</script></html>");
  writeFileSync("tests/fixtures/dokumentum.pdf", "%PDF-1.7 teszt");
}
