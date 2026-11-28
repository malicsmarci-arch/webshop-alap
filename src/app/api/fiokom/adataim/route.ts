import { getCurrentUser } from "@/server/auth/session";
import { exportMyData } from "@/server/services/account";

/** GDPR adatexport: a bejelentkezett felhasználó SAJÁT adatai JSON letöltésként. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response(JSON.stringify({ error: "Bejelentkezés szükséges." }), { status: 401, headers: { "content-type": "application/json; charset=utf-8" } });
  const data = await exportMyData(user.id);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="adataim-${date}.json"`,
      "cache-control": "no-store, private",
      "x-content-type-options": "nosniff",
    },
  });
}
