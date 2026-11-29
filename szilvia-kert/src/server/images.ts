import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { PHOTO_RULES } from "@/lib/quote";
import { UserError } from "./errors";
import { objectStore } from "./storage";

export type SniffedType = "image/jpeg" | "image/png" | "image/webp" | "image/heic";

/** Tartalom-alapú típusfelismerés: a fájlnévben és a kliens MIME-típusában nem bízunk. */
export function sniffImage(buf: Buffer): SniffedType | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.subarray(4, 8).toString("latin1") === "ftyp" && /^(heic|heix|hevc|mif1|msf1|heim|heis)/.test(buf.subarray(8, 12).toString("latin1"))) return "image/heic";
  return null;
}

export interface StoredImage {
  storageKey: string;
  thumbKey: string;
  sizeBytes: number;
  width: number;
  height: number;
}

/**
 * Kép ellenőrzése és mentése: méretkorlát, típusfelismerés, majd ÚJRAKÓDOLÁS JPEG-be.
 * Az újrakódolás eltávolítja az EXIF-adatokat (benne a fotó GPS-koordinátáit), és kizárja,
 * hogy képnek álcázott más tartalom kerüljön a tárolóba. A kulcs szerveroldalon generált.
 */
export async function processAndStoreImage(buf: Buffer): Promise<StoredImage> {
  if (buf.length === 0) throw new UserError("Üres fájl érkezett.", "empty");
  if (buf.length > PHOTO_RULES.maxUploadBytes) throw new UserError("Ez a kép túl nagy (legfeljebb 8 MB tölthető fel).", "too_large");
  const type = sniffImage(buf);
  if (!type) throw new UserError("Csak fénykép tölthető fel (JPEG, PNG vagy WebP).", "bad_type");
  if (type === "image/heic") throw new UserError("Ezt a HEIC-képet nem tudtuk átalakítani. Kérjük, JPEG-ként mentse el, vagy készítsen róla képernyőfotót.", "heic");
  let main: Buffer;
  let thumb: Buffer;
  let width: number;
  let height: number;
  try {
    const base = sharp(buf, { failOn: "error", limitInputPixels: 60_000_000 }).rotate();
    const out = await base.clone().resize({ width: PHOTO_RULES.maxEdge, height: PHOTO_RULES.maxEdge, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    main = out.data;
    width = out.info.width;
    height = out.info.height;
    thumb = await base.clone().resize({ width: 480, height: 480, fit: "cover" }).flatten({ background: "#ffffff" }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
  } catch {
    throw new UserError("Ez a kép sérült, nem tudtuk feldolgozni. Próbálja meg egy másikkal.", "corrupt");
  }
  const stem = `ajanlat/${new Date().toISOString().slice(0, 7)}/${randomBytes(16).toString("hex")}`;
  const store = objectStore();
  await store.put(`${stem}.jpg`, main, "image/jpeg");
  await store.put(`${stem}-t.jpg`, thumb, "image/jpeg");
  return { storageKey: `${stem}.jpg`, thumbKey: `${stem}-t.jpg`, sizeBytes: main.length, width, height };
}

export async function deleteStoredImage(img: { storageKey: string; thumbKey: string }): Promise<void> {
  const store = objectStore();
  await Promise.allSettled([store.delete(img.storageKey), store.delete(img.thumbKey)]);
}
