/**
 * Admin jelszó kivonatolása az ADMIN_PASSWORD_HASH környezeti változóhoz.
 * Futtatás: pnpm admin:hash   (a jelszót rejtve kéri be; nem kerül a parancssori előzményekbe)
 */
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline";

async function readHidden(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) {
    // csővezetékből (pl. jelszókezelőből) is olvasható
    const chunks: Buffer[] = [];
    for await (const c of process.stdin) chunks.push(c as Buffer);
    return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const out = rl as unknown as { _writeToOutput: (s: string) => void };
  process.stdout.write(prompt);
  out._writeToOutput = () => undefined; // a begépelt karakterek ne jelenjenek meg
  return new Promise((resolve) => rl.question("", (answer) => (rl.close(), process.stdout.write("\n"), resolve(answer))));
}

const password = await readHidden("Új admin jelszó (min. 12 karakter): ");
if (password.length < 12) {
  console.error("A jelszó túl rövid (legalább 12 karakter kell).");
  process.exit(1);
}
const salt = randomBytes(16).toString("hex");
console.log(`\nÁllítsa be ezt a környezeti változót (az ADMIN_PASSWORD ezután törölhető):\n\nADMIN_PASSWORD_HASH='scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}'\n`);
