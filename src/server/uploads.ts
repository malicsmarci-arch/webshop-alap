import "server-only";
import { randomBytes } from "node:crypto";
import sharp, { type Metadata } from "sharp";
import type { UploadPurpose } from "@prisma/client";
import { db } from "./db";
import { UserError } from "./errors";
import { objectStore } from "./storage";

const MAX_BYTES = 10 * 1024 * 1024;

function sniff(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(4, 12).toString().includes("ftypheic") || buf.subarray(4, 12).toString().includes("ftypmif1")) return "image/heic";
  return null;
}

/**
 * Kép mentése: tartalom-alapú típusellenőrzés (nem a fájlnév/kliens MIME),
 * méretkorlát, újrakódolás WebP-be – ez eltávolítja az EXIF/GPS metaadatot.
 * A fájl a privát objektumtárolóba kerül (helyi könyvtár / volume vagy S3-kompatibilis bucket).
 */
export async function saveImage(file: File, purpose: UploadPurpose, owner: { userId?: string | null; anonymousToken?: string | null }) {
  if (!file || file.size === 0) throw new UserError("Nincs kiválasztott fájl.");
  if (file.size > MAX_BYTES) throw new UserError("A fájl legfeljebb 10 MB lehet.");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type) throw new UserError("Csak JPEG, PNG vagy WebP kép tölthető fel.");
  let out: Buffer;
  let meta: Metadata;
  try {
    const img = sharp(buf, { failOn: "error" }).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true });
    out = await img.webp({ quality: 82 }).toBuffer();
    meta = await sharp(out).metadata();
  } catch {
    throw new UserError("A kép nem dolgozható fel.");
  }
  const key = `${new Date().toISOString().slice(0, 7)}/${randomBytes(16).toString("hex")}.webp`;
  await objectStore().put(key, out, "image/webp");
  return db.upload.create({
    data: { ownerId: owner.userId ?? null, anonymousToken: owner.anonymousToken ?? null, purpose, storageKey: key, mimeType: "image/webp", sizeBytes: out.length, width: meta.width, height: meta.height, originalName: file.name?.slice(0, 120) },
  });
}

export async function readUpload(storageKey: string): Promise<Buffer> {
  try {
    return await objectStore().get(storageKey);
  } catch (e) {
    if (e instanceof Error && e.message.includes("kulcs")) throw new UserError("Érvénytelen útvonal.");
    throw e;
  }
}
