import { describe, expect, it } from "vitest";
import { fieldErrors, normalizePhone, quoteSchema } from "./quote";

const valid = {
  services: ["gyepapolas"], frequency: "egyszeri", settlement: "Keszthely", message: "", photoIds: [],
  name: "Teszt Elek", phone: "06 30 123 4567", email: "", contactPreference: "telefon", consent: true,
  draftToken: "0123456789abcdef0123",
};

describe("ajánlatkérés sémája", () => {
  it("elfogadja a minimális, érvényes kérést", () => {
    expect(quoteSchema.safeParse(valid).success).toBe(true);
  });
  it("kötelező: munka, gyakoriság, település, név, telefon, hozzájárulás", () => {
    const r = quoteSchema.safeParse({ ...valid, services: [], frequency: undefined, settlement: "", name: "", phone: "", consent: false });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(["consent", "frequency", "name", "phone", "services", "settlement"]);
  });
  it("hibás telefonszámot és e-mail-címet elutasít", () => {
    expect(quoteSchema.safeParse({ ...valid, phone: "12345" }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...valid, phone: "telefon" }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...valid, email: "nem-email" }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...valid, email: "valaki@pelda.hu" }).success).toBe(true);
  });
  it("e-mailes válaszhoz e-mail-cím kell", () => {
    const r = quoteSchema.safeParse({ ...valid, contactPreference: "email" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).email).toBeTruthy();
  });
  it("„Más” munkánál leírás kell", () => {
    expect(quoteSchema.safeParse({ ...valid, services: ["egyeb"] }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...valid, services: ["egyeb"], message: "Kerti tó tisztítása" }).success).toBe(true);
  });
  it("ismeretlen szolgáltatást, túl sok fotót, hibás tokent elutasít", () => {
    expect(quoteSchema.safeParse({ ...valid, services: ["hack"] }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...valid, photoIds: Array(7).fill("abcdefgh12345") }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...valid, draftToken: "../../etc" }).success).toBe(false);
  });
  it("telefonszám normalizálása", () => {
    expect(normalizePhone("+36 (30) 123-4567")).toBe("+36301234567");
    expect(normalizePhone("06/30 123 4567")).toBe("06301234567");
  });
});
