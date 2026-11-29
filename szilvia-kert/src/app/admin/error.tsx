"use client";
import { useEffect } from "react";

/** Admin hibaoldal: adatbázis-kiesésnél vagy váratlan hibánál érthető, magyar üzenet az alapértelmezett angol helyett. */
export default function AdminError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
      <h1 className="font-display text-3xl">Az ajánlatkérések most nem tölthetők be.</h1>
      <p className="mt-4 text-ink-soft">Valószínűleg átmenetileg nem érhető el az adatbázis. A beérkezett kérések nem vesztek el – próbálja újra egy perc múlva.</p>
      {error.digest && <p className="mt-3 text-sm text-ink-soft">Hibaazonosító a naplóhoz: {error.digest}</p>}
      {/* teljes újratöltés: a szerveroldali adatokat is újra lekéri (a `reset()` csak a kliensoldali részt rajzolná újra) */}
      <button type="button" onClick={() => window.location.reload()} className="btn btn-dark mt-6">Újrapróbálom</button>
    </main>
  );
}
