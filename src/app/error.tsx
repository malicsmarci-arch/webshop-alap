"use client";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-3xl">Váratlan hiba történt</h1>
      <p className="max-w-md text-muted">Kérjük, próbálja újra. Ha a hiba ismétlődik, írjon nekünk – a részleteket naplóztuk.</p>
      <button onClick={reset} className="rounded-full bg-ink px-5 py-2.5 text-paper">Újrapróbálás</button>
    </div>
  );
}
