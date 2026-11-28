/**
 * Az első valódi (nem demó) tulajdonosi fiók létrehozása – éles vagy üres adatbázison, seed nélkül.
 *
 *   printf '%s' "$JELSZO" | pnpm owner:create --email te@boltod.hu --name "Teljes Név"
 *
 * A jelszót a szabványos bemenetről olvassa (így nem kerül a parancssori előzménybe és a folyamatlistába).
 * Csak akkor hoz létre fiókot, ha még nincs aktív, nem demó tulajdonos – meglévő fiókot nem ír felül.
 * Belépés után a további munkatársakat az adminban kell felvenni (Felhasználók és szerepek).
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword, passwordIssues } from "../../src/server/auth/password";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) throw new Error("Használat: printf '%s' \"$JELSZO\" | pnpm owner:create --email <e-mail> --name \"<név>\"");
  const password = await readStdin();
  if (!password) throw new Error("A jelszót a szabványos bemeneten kell megadni (pl. printf '%s' \"$JELSZO\" | …).");
  const issues = passwordIssues(password);
  if (issues.length) throw new Error(`Gyenge jelszó: ${issues.join(" ")}`);

  const db = new PrismaClient();
  try {
    const existing = await db.user.findFirst({ where: { kind: "STAFF", staffRole: "OWNER", isDemo: false, isActive: true }, select: { email: true } });
    if (existing) throw new Error(`Már van aktív tulajdonosi fiók (${existing.email}). Új munkatársat az adminban vegyen fel.`);
    if (await db.user.findUnique({ where: { email }, select: { id: true } })) throw new Error("Ezzel az e-mail címmel már létezik fiók.");
    const u = await db.user.create({ data: { email, name, kind: "STAFF", staffRole: "OWNER", isDemo: false, passwordHash: await hashPassword(password) } });
    await db.auditLog.create({ data: { actorId: u.id, action: "owner.bootstrap", entityType: "User", entityId: u.id, after: { email, role: "OWNER" } } });
    console.log(`✔ Tulajdonosi fiók létrehozva: ${email}. Belépés: /belepes – ajánlott a kétlépcsős belépés bekapcsolása (Admin › Biztonság).`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(`✘ ${(e as Error).message}`);
  process.exit(1);
});
