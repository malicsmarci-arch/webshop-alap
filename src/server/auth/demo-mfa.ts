import { createHmac } from "node:crypto";
import { base32Encode } from "./totp";

/**
 * KIZÁRÓLAG a staging DEMÓ munkatársi fiókjaihoz: a TOTP-titkot egy sealed staging-titokból
 * (DEMO_MFA_SEED) fiókonként származtatjuk, hogy az automatikus élő tesztek és a tesztelő be tudjanak
 * lépni. Valódi (nem demó) fiók és production adatbázis soha nem kap így titkot (lásd seed.ts).
 */
export const DEMO_MFA_SEED_MIN = 32;

export function demoMfaSecret(seed: string, email: string): string {
  if (seed.length < DEMO_MFA_SEED_MIN) throw new Error(`DEMO_MFA_SEED túl rövid (min. ${DEMO_MFA_SEED_MIN} karakter).`);
  return base32Encode(createHmac("sha256", seed).update(`webshop-demo-mfa:${email.toLowerCase()}`).digest().subarray(0, 20));
}
