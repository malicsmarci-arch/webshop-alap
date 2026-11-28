"use client";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

/** Admin hibahatár: jogosultsághiány és váratlan hiba – belső részletek nélkül. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const forbidden = /jogosults|Bejelentkezés/i.test(error.message);
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <ShieldAlert className="mx-auto size-10 text-amber" aria-hidden />
      <h1 className="mt-4 text-3xl">{forbidden ? "Nincs jogosultsága ehhez a modulhoz" : "Váratlan hiba történt"}</h1>
      <p className="mt-2 text-muted">{forbidden ? "A szerepköréhez ez a funkció nem tartozik. Ha szüksége van rá, kérje a tulajdonostól." : "Kérjük, próbálja újra. A hibát naplóztuk."}</p>
      <div className="mt-6 flex justify-center gap-4 text-sm">
        <Link href="/admin" className="link">Vissza az adminba</Link>
        {!forbidden && <button onClick={reset} className="link">Újrapróbálás</button>}
      </div>
    </div>
  );
}
