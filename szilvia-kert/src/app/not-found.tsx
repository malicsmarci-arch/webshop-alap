import Link from "next/link";

export const metadata = { title: "Ez az oldal nem található", robots: { index: false, follow: false } };

/** Nem létező címek. (A webhely fejléce nélkül jelenik meg, ezért önálló, egyszerű oldal.) */
export default function NotFound() {
  return (
    <main className="wrap flex min-h-dvh flex-col justify-center py-20">
      <h1 className="display-2 max-w-[18ch]">Ezt az oldalt benőtte a gaz.</h1>
      <p className="lead mt-5 max-w-[48ch] text-ink-soft">A keresett oldal nem található – lehet, hogy elírás volt a címben, vagy az oldal már máshol van.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-dark">Vissza a főoldalra</Link>
        <Link href="/ajanlatkeres" className="btn btn-primary">Ajánlatot kérek</Link>
      </div>
    </main>
  );
}
