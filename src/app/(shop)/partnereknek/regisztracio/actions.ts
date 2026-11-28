"use server";
import { headers } from "next/headers";
import { createSession, getCurrentUser } from "@/server/auth/session";
import { safe, UserError, type ActionResult } from "@/server/errors";
import { registerPartner } from "@/server/services/partner";
import { enforce, RATE_RULES } from "@/server/rate-limit";

export async function registerPartnerAction(_: unknown, form: FormData): Promise<ActionResult<{ type: string }>> {
  return safe(async () => {
    await enforce(RATE_RULES.partnerRegister);
    if (await getCurrentUser()) throw new UserError("Már be van jelentkezve. Partneri fiókot új e-mail címmel, kijelentkezve regisztrálhat.");
    const s = (k: string) => String(form.get(k) ?? "");
    const { user, account } = await registerPartner({
      companyName: s("companyName"),
      taxNumber: s("taxNumber"),
      euVatNumber: s("euVatNumber"),
      registrationNumber: s("registrationNumber"),
      type: s("type"),
      billing: { postalCode: s("postalCode"), city: s("city"), street: s("street") },
      website: s("website"),
      contactName: s("contactName"),
      email: s("email"),
      phone: s("phone"),
      password: s("password"),
      message: s("message"),
      privacy: form.get("privacy") === "on",
      terms: form.get("terms") === "on",
    });
    await createSession(user.id, (await headers()).get("user-agent"));
    return { type: account.type };
  });
}
