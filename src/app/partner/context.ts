import "server-only";
import { partnerContextOf, type PartnerContext } from "@/server/auth/guards";
import { getCurrentUser } from "@/server/auth/session";

/**
 * Partneri oldalak kontextusa. A layout kezeli a nem jóváhagyott / nem partner
 * eseteket; az oldal ilyenkor nem renderel semmit (null).
 */
export async function partnerPageContext(): Promise<PartnerContext | null> {
  return partnerContextOf(await getCurrentUser());
}
