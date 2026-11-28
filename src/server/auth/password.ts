import bcrypt from "bcryptjs";

const ROUNDS = 11;
/**
 * A bcrypt csak az első 72 bájtot használja: hosszabb jelszónál a 72. bájt utáni rész nem számítana
 * (két, csak a végén eltérő jelszó ugyanazt a hash-t adná). Ezért a hosszabbat nem fogadjuk el –
 * sem beállításkor, sem belépéskor. Bájtban mérünk: egy ékezetes betű 2 bájt UTF-8-ban.
 */
export const PASSWORD_MAX_BYTES = 72;
export const passwordBytes = (pw: string) => new TextEncoder().encode(pw).length;

export async function hashPassword(pw: string): Promise<string> {
  if (passwordBytes(pw) > PASSWORD_MAX_BYTES) throw new Error("A jelszó túl hosszú (legfeljebb 72 bájt).");
  return bcrypt.hash(pw, ROUNDS);
}

export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  if (passwordBytes(pw) > PASSWORD_MAX_BYTES) return false;
  return bcrypt.compare(pw, hash);
}

export function passwordIssues(pw: string): string[] {
  const issues: string[] = [];
  if (pw.length < 10) issues.push("Legalább 10 karakter.");
  if (passwordBytes(pw) > PASSWORD_MAX_BYTES) issues.push("Legfeljebb 72 bájt (kb. 72 ékezet nélküli vagy 36 ékezetes karakter).");
  if (!/[a-zá-ű]/i.test(pw) || !/\d/.test(pw)) issues.push("Tartalmazzon betűt és számot is.");
  return issues;
}
