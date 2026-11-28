import { describe, expect, it } from "vitest";
import { testDatabaseIssues } from "./test-db";

describe("tesztadatbázis-őr", () => {
  it("helyi …_test adatbázis elfogadva", () => {
    expect(testDatabaseIssues("postgresql://u:p@localhost:5432/webshop_test?schema=public")).toEqual([]);
    expect(testDatabaseIssues("postgresql://u:p@127.0.0.1/test")).toEqual([]);
  });
  it("a „test” szó máshol az URL-ben nem elég", () => {
    expect(testDatabaseIssues("postgresql://test:p@localhost:5432/webshop?application_name=test").length).toBeGreaterThan(0);
    expect(testDatabaseIssues("postgresql://u:p@localhost:5432/contest").length).toBeGreaterThan(0);
    expect(testDatabaseIssues("postgresql://u:p@localhost:5432/latest_prod").length).toBeGreaterThan(0);
  });
  it("távoli adatbázis csak kifejezett engedéllyel", () => {
    const remote = "postgresql://u:p@postgres.railway.internal:5432/webshop_test";
    expect(testDatabaseIssues(remote).join(" ")).toMatch(/nem helyi/);
    expect(testDatabaseIssues(remote, { allowRemote: true })).toEqual([]);
  });
  it("nem egyezhet a fejlesztői adatbázissal", () => {
    const url = "postgresql://u:p@localhost:5432/webshop_test";
    expect(testDatabaseIssues(url, { forbidden: ["postgresql://x:y@localhost/webshop_test?schema=public"] }).join(" ")).toMatch(/megegyezik/);
  });
  it("hiányzó vagy hibás URL", () => {
    expect(testDatabaseIssues(undefined)).toEqual(["TEST_DATABASE_URL hiányzik."]);
    expect(testDatabaseIssues("nem-url")).toEqual(["TEST_DATABASE_URL nem érvényes URL."]);
  });
});
