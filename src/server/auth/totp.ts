import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * TOTP (RFC 6238, HMAC-SHA1, 30 s, 6 számjegy) – a Google Authenticator, Microsoft Authenticator,
 * 1Password stb. alapértelmezése. Külső függőség nélkül.
 */
export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 6;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Uint8Array): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("Érvénytelen base32 karakter.");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Új, 160 bites titok base32-ben. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(key: Buffer, counter: number, digits = TOTP_DIGITS): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", key).update(msg).digest();
  const off = h[h.length - 1] & 0xf;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const totpStep = (nowMs = Date.now()) => Math.floor(nowMs / 1000 / TOTP_PERIOD);

export function totp(secretB32: string, nowMs = Date.now()): string {
  return hotp(base32Decode(secretB32), totpStep(nowMs));
}

/**
 * Ellenőrzés ±1 lépés óraeltéréssel. Visszajátszás ellen: csak a `lastStep`-nél NAGYOBB lépés fogadható el
 * (ugyanaz a kód másodszor nem használható). Siker esetén a felhasznált lépést adja vissza.
 */
export function verifyTotp(secretB32: string, code: string, opts: { nowMs?: number; lastStep?: number | null; window?: number } = {}): { ok: true; step: number } | { ok: false } {
  const c = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return { ok: false };
  const key = base32Decode(secretB32);
  const now = totpStep(opts.nowMs);
  const w = opts.window ?? 1;
  for (let d = -w; d <= w; d++) {
    const step = now + d;
    if (opts.lastStep != null && step <= opts.lastStep) continue;
    const a = Buffer.from(hotp(key, step));
    if (timingSafeEqual(a, Buffer.from(c))) return { ok: true, step };
  }
  return { ok: false };
}

export function otpauthUri(issuer: string, account: string, secretB32: string): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD}`;
}

/** Helyreállító kódok: 10 × „xxxx-xxxx” (a–z, 2–9, félreolvasható karakterek nélkül); csak a hash-ük tárolódik. */
const RC_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function generateRecoveryCodes(n = 10): string[] {
  return Array.from({ length: n }, () => {
    const b = randomBytes(8);
    const s = Array.from(b, (x) => RC_ALPHABET[x % RC_ALPHABET.length]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
}
export const normalizeRecoveryCode = (c: string) => c.toLowerCase().replace(/[^a-z0-9]/g, "");
export const hashRecoveryCode = (c: string) => createHash("sha256").update(`webshop-rc:${normalizeRecoveryCode(c)}`).digest("hex");
