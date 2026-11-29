import { Plus } from "lucide-react";

/** Gyakori kérdések natív <details> elemmel: JavaScript nélkül is működik, billentyűzettel kezelhető. */
export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="border-t border-line">
      {items.map((item) => (
        <details key={item.q} className="group border-b border-line">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            <span>{item.q}</span>
            <Plus aria-hidden size={22} className="mt-0.5 flex-none text-lawn transition-transform duration-200 group-open:rotate-45" />
          </summary>
          <p className="max-w-[65ch] pb-6 text-ink-soft">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
