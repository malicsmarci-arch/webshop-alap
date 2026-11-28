import globalSetup from "../integration/global-setup";
/** Ugyanaz, mint az integrációs teszteknél: tesztadatbázis migrálása + demó seed. */
export default async function setup() {
  globalSetup();
}
