import Link from "next/link";
import { Leaf, Snowflake, Sprout, Sun, type LucideIcon } from "lucide-react";
import { CALENDAR } from "@/content/calendar";
import { serviceHref } from "@/content/services";
import { cn } from "@/lib/cn";

/**
 * A kert éve falinaptárként: tizenkét naptárlap, mindegyiken a hónap sorszáma, az évszak és a teendők.
 * A lapok fejléce az évszak színét viseli (tél, tavasz, nyár, ősz), így ránézésre látszik az év ritmusa.
 * Az aktuális hónap lapja sötét fejlécű, „Most időszerű” jelöléssel, és mindig az első helyen áll.
 * Mobilon vízszintesen lapozható, így nem nyújtja meg az oldalt.
 */
const SEASONS: { name: string; icon: LucideIcon; head: string }[] = [
  { name: "Tél", icon: Snowflake, head: "bg-[#d9e8ec]" },
  { name: "Tavasz", icon: Sprout, head: "bg-[#d8eac4]" },
  { name: "Nyár", icon: Sun, head: "bg-[#fbe7a1]" },
  { name: "Ősz", icon: Leaf, head: "bg-[#f4d9bb]" },
];
/** december–február: tél (0), március–május: tavasz (1), … */
const seasonOf = (month: number) => SEASONS[Math.floor(((month + 1) % 12) / 3)];

export function GardenYear({ current }: { current: number }) {
  const order = [...CALENDAR.keys()].map((i) => (i + current) % 12);
  return (
    <ol className="-mx-5 flex snap-x snap-mandatory scroll-pl-5 gap-4 overflow-x-auto px-5 pt-3 pb-4 md:-mx-10 md:scroll-pl-10 md:px-10 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-x-5 lg:gap-y-8 lg:overflow-visible lg:px-0 lg:pb-0" aria-label="Kerti teendők hónapról hónapra">
      {order.map((i) => {
        const m = CALENDAR[i];
        const now = i === current;
        const season = seasonOf(i);
        const Icon = season.icon;
        return (
          <li
            key={m.name}
            aria-current={now ? "date" : undefined}
            className={cn("relative flex w-[72%] flex-none snap-start flex-col rounded-2xl bg-white xs:w-[56%] sm:w-[38%] lg:w-auto", now ? "shadow-[0_10px_30px_-12px_rgb(30_59_44/0.55)] ring-2 ring-yew" : "ring-1 ring-line")}
          >
            {/* a falinaptár spirálja */}
            <span aria-hidden className="absolute inset-x-0 -top-2 flex justify-center gap-10">
              {[0, 1].map((r) => (
                <span key={r} className={cn("h-5 w-2 rounded-full ring-2 ring-paper", now ? "bg-primrose-deep" : "bg-yew")} />
              ))}
            </span>
            <div className={cn("flex items-end justify-between gap-3 rounded-t-2xl px-5 pt-6 pb-4", now ? "bg-yew text-white" : cn(season.head, "text-yew"))}>
              <div>
                <p className={cn("flex items-center gap-1.5 text-xs font-bold tracking-[0.08em] uppercase", now ? "text-primrose" : "text-yew")}>
                  <Icon aria-hidden size={15} strokeWidth={2.4} />
                  {now ? "Most időszerű" : season.name}
                </p>
                <p className="mt-1.5 font-display text-2xl leading-none font-semibold">{m.name}</p>
              </div>
              <span aria-hidden className="font-display text-5xl leading-[0.8] font-semibold tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
            </div>
            <ul className="flex-1 divide-y divide-dashed divide-line px-5 py-2 text-[0.9375rem] leading-snug">
              {m.tasks.map((t) => (
                <li key={t.label}>
                  <Link href={serviceHref(t.service)} className="group flex items-start gap-2.5 py-2.5 text-ink hover:text-lawn">
                    <span aria-hidden className="mt-[0.2em] size-3.5 flex-none rounded-[4px] border-2 border-lawn group-hover:bg-lawn" />
                    <span className="underline decoration-transparent underline-offset-[0.25em] group-hover:decoration-current">{t.label}</span>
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
