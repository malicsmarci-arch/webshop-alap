"use client";
import { formatPhone, SITE } from "@/config/site";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="wrap py-20 md:py-28">
      <h1 className="display-2 max-w-[18ch]">Valami elakadt.</h1>
      <p className="lead mt-5 max-w-[48ch] text-ink-soft">Az oldal betöltése közben hiba történt. Próbálja meg újra{SITE.phone ? `, vagy hívjon: ${formatPhone(SITE.phone)}` : ""}.</p>
      <button type="button" onClick={reset} className="btn btn-dark mt-8">Újrapróbálom</button>
    </section>
  );
}
