import { describe, expect, it } from "vitest";
import { clientServerIssue, libpqUrl, redactUrl, withDatabase } from "./db-url";

describe("Prisma-URL → libpq-URL (mentés)", () => {
  it("TLS-paraméterek megmaradnak, csak a Prisma-specifikusak tűnnek el", () => {
    const t = libpqUrl("postgresql://u:p%40ss@db.example:5432/app?schema=public&sslmode=require&sslrootcert=%2Fetc%2Fca.pem&connection_limit=5&pool_timeout=10&pgbouncer=true&options=-c%20statement_timeout%3D0&application_name=mentes");
    const u = new URL(t.url);
    expect(u.searchParams.get("sslmode")).toBe("require");
    expect(u.searchParams.get("sslrootcert")).toBe("/etc/ca.pem");
    expect(u.searchParams.get("options")).toBe("-c statement_timeout=0");
    expect(u.searchParams.get("application_name")).toBe("mentes");
    for (const k of ["schema", "connection_limit", "pool_timeout", "pgbouncer"]) expect(u.searchParams.has(k)).toBe(false);
    expect(u.password).toBe("p%40ss");
    expect(t).toMatchObject({ schema: "public", database: "app" });
  });
  it("nem public séma átadva", () => {
    expect(libpqUrl("postgres://u@h/db?schema=tenant_a").schema).toBe("tenant_a");
    expect(libpqUrl("postgres://u@h/db").schema).toBe("public");
  });
  it("nem PostgreSQL URL elutasítva", () => {
    expect(() => libpqUrl("mysql://u@h/db")).toThrow();
  });
  it("adatbázisnév csere a paraméterek megtartásával; jelszó kitakarás", () => {
    const w = withDatabase("postgresql://u:p@h:5432/app?sslmode=require", "app_restore_drill_1");
    expect(w).toBe("postgresql://u:p@h:5432/app_restore_drill_1?sslmode=require");
    expect(redactUrl(w)).not.toContain(":p@");
  });
  it("kliens–szerver verzió: régebbi pg_dump hiba, azonos vagy újabb rendben", () => {
    expect(clientServerIssue("pg_dump (PostgreSQL) 16.15 (Ubuntu)", 180001)).toMatch(/legalább PostgreSQL 18/);
    expect(clientServerIssue("pg_dump (PostgreSQL) 18.1", 180001)).toBeNull();
    expect(clientServerIssue("pg_dump (PostgreSQL) 17.2", 160010)).toBeNull();
  });
});
