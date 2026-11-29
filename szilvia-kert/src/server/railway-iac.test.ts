/**
 * A Railway IaC fájl kiértékelése a hivatalos SDK-val – Railway-fiók és hálózat nélkül.
 * Ellenőrzi, hogy a staging konfiguráció nem tartalmaz titkot, GitHub-forrást, és megfelel az alkalmazás elvárásainak.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRailwayContext } from "railway/iac";
import program from "../../.railway/railway";

type Var = { type: string; value?: unknown };
type Node = { address: string; type: string; name: string; source?: unknown; build?: Record<string, unknown>; deploy?: Record<string, unknown>; variables?: Record<string, Var> };
const evaluate = async (environment: string) => (await (program as unknown as (ctx: unknown) => Promise<{ name: string; resources: Node[] }>)(createRailwayContext({ environment, command: "plan" } as never))) as { name: string; resources: Node[] };

describe("Railway IaC (staging)", () => {
  it("önálló projekt: web szolgáltatás, saját adatbázis és bucket", async () => {
    const p = await evaluate("staging");
    expect(p.name).toBe("szilvia-kert");
    expect(p.resources.map((r) => r.address).sort()).toEqual(["bucket.uploads", "database.Postgres", "service.web"].sort());
  });
  it("nincs GitHub-forrás, a build a Dockerfile-ból megy, van állapotellenőrzés", async () => {
    const web = (await evaluate("staging")).resources.find((r) => r.address === "service.web")!;
    expect(web.source).toBeUndefined();
    expect(web.build).toMatchObject({ builder: "DOCKERFILE", dockerfilePath: "Dockerfile" });
    expect(web.deploy).toMatchObject({ healthcheckPath: "/api/health" });
  });
  it("a titkok értéke nincs a fájlban; az előnézet nem indexelhető; nem megy ki valódi e-mail", async () => {
    const vars = (await evaluate("staging")).resources.find((r) => r.address === "service.web")!.variables!;
    for (const secret of ["SESSION_SECRET", "ADMIN_PASSWORD_HASH", "PREVIEW_BASIC_AUTH", "SITE_URL"]) expect(vars[secret]?.type, secret).not.toBe("literal");
    expect(vars.PUBLIC_INDEXING).toMatchObject({ type: "literal", value: "false" });
    expect(vars.EMAIL_PROVIDER).toMatchObject({ type: "literal", value: "log" });
    expect(vars.STORAGE_DRIVER).toMatchObject({ type: "literal", value: "s3" });
    expect(vars.ADMIN_PASSWORD).toBeUndefined(); // csak a kivonatolt jelszó
    // a forrásfájlban sincs titoknak látszó érték
    const src = readFileSync(".railway/railway.ts", "utf8");
    expect(src).not.toMatch(/scrypt\$|xkeysib|postgres(ql)?:\/\/[^"]*:[^"]*@/);
  });
  it("ismeretlen környezetre (pl. production) hibát dob", async () => {
    await expect(evaluate("production")).rejects.toThrow(/staging/);
    await expect(evaluate("")).rejects.toThrow();
  });
});
