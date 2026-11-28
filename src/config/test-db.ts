/**
 * Tesztadatbázis-őr: az integrációs tesztek migrálnak, seedelnek és adatot írnak, ezért csak
 * kifejezetten tesztcélú, helyi adatbázison futhatnak. Az „URL-ben valahol szerepel a test
 * szó” ellenőrzés kevés volt (pl. `…@prod.example/app?application_name=test` átment volna).
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function testDatabaseIssues(url: string | undefined, opts: { forbidden?: Array<string | undefined>; allowRemote?: boolean } = {}): string[] {
  if (!url) return ["TEST_DATABASE_URL hiányzik."];
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return ["TEST_DATABASE_URL nem érvényes URL."];
  }
  const issues: string[] = [];
  const name = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (!/(^|[_-])test([_-]\w+)?$/i.test(name)) issues.push(`Az adatbázis neve („${name || "üres"}”) nem tesztadatbázisra utal (…_test).`);
  if (!opts.allowRemote && !LOCAL_HOSTS.has(u.hostname)) issues.push(`A tesztadatbázis nem helyi (${u.hostname}); távoli adatbázishoz ALLOW_REMOTE_TEST_DB=1 kell.`);
  const key = (s: string) => {
    const x = new URL(s);
    return `${x.hostname}:${x.port || "5432"}/${x.pathname.replace(/^\//, "")}`;
  };
  for (const other of opts.forbidden ?? []) {
    if (!other) continue;
    try {
      if (key(other) === key(url)) issues.push("A tesztadatbázis megegyezik a fejlesztői / alkalmazás-adatbázissal.");
    } catch {
      /* érvénytelen másik URL – nem ütközhet */
    }
  }
  return issues;
}
