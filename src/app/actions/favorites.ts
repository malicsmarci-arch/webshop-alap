"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import { safe, type ActionResult } from "@/server/errors";
import { isFavorite, toggleFavorite as toggle } from "@/server/services/account";

/** Kedvenc be/ki. Bejelentkezés nélkül { ok: false, error: "login" }. */
export async function toggleFavorite(productId: string): Promise<ActionResult<{ favorite: boolean }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "login" };
  return safe(async () => {
    if (typeof productId !== "string" || productId.length > 40) throw new Error("bad id");
    const favorite = await toggle(user.id, productId);
    revalidatePath("/fiokom/kedvencek");
    return { favorite };
  });
}

/** Kezdeti állapot lekérése (ha a hívó oldal nem adja át). */
export async function favoriteState(productId: string): Promise<{ loggedIn: boolean; favorite: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof productId !== "string" || productId.length > 40) return { loggedIn: !!user, favorite: false };
  return { loggedIn: true, favorite: await isFavorite(user.id, productId) };
}
