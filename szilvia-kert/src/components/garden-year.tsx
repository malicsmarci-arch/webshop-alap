import Link from "next/link";
import { CALENDAR } from "@/content/calendar";
import { serviceHref } from "@/content/services";
import { cn } from "@/lib/cn";

/**
 * A kert éve: tizenkét hónap, mindegyikben a legfontosabb teendő. Az aktuális hónap kiemelve.
 * Ez mutatja meg a legvilágosabban, miért éri meg a rendszeres gondozás: a kertben mindig van időszerű munka.
 * Mobilon vízszintesen görgethető, az aktuális hónap kerül előre.
 */
export function GardenYear({ current }: { current: number }) {
  const order = [...CALENDAR.keys()].map((i) => (i + current) % 12);
  return (
    <ol className="-mx-5 flex snap-x snap-mandatory scroll-pl-5 gap-3 md:scroll-pl-10 overflow-x-auto px-5 pb-4 md:-mx-10 md:px-10 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-x-4 lg:gap-y-8 lg:overflow-visible lg:px-0 lg:pb-0" aria-label="Kerti teendők hónapról hónapra">
      {order.map((i) => {
        const m = CALENDAR[i];
        const now = i === current;
        return (
          <li key={m.name} className={cn("w-[62%] flex-none snap-start rounded-2xl p-5 xs:w-[46%] sm:w-[32%] lg:w-auto", now ? "bg-yew text-white" : "bg-white ring-1 ring-line")} aria-current={now ? "date" : undefined}>
            <p className={cn("font-display text-xl font-semibold leading-none", !now && "text-yew")}>{m.name}</p>
            {now && <p className="mt-1.5 text-sm font-semibold text-primrose">Most időszerű</p>}
            <ul className={cn("mt-4 space-y-2 text-[0.9375rem] leading-snug", now ? "text-white/90" : "text-ink-soft")}>
              {m.tasks.slice(0, now ? 4 : 3).map((t) => (
                <li key={t.label}>
                  <Link href={serviceHref(t.service)} className="underline decoration-current/30 underline-offset-[0.25em] hover:decoration-current">
                    {t.label}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
