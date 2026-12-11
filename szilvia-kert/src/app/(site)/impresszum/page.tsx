import type { Metadata } from "next";
import { Missing } from "@/components/missing";
import { PageHeader } from "@/components/page-header";
import { formatPhone, SITE } from "@/config/site";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "Impresszum", description: `A ${SITE.name} weboldal üzemeltetőjének és tárhelyszolgáltatójának adatai, elérhetőségei.`, path: "/impresszum", noindex: true });

export default function ImprintPage() {
  const L = SITE.legal;
  // Az elektronikus levelezési cím megadását jogszabály írja elő a szolgáltató adatai között; kapcsolattartásra
  // az oldal máshol nem hirdeti (Szilvia telefonon tart kapcsolatot).
  const rows: [string, React.ReactNode][] = [
    ["Szolgáltató", L.operatorName ?? <Missing key="n" what="név / cégnév" />],
    ["Székhely", L.address ?? <Missing key="a" what="székhely" />],
    ["Adószám", L.taxNumber ?? <Missing key="t" what="adószám" />],
    ["Nyilvántartási szám", L.registrationNumber ?? <Missing key="r" what="egyéni vállalkozói nyilvántartási szám vagy cégjegyzékszám" />],
    ["Telefon", formatPhone(SITE.phone)],
    ["Elektronikus levelezési cím", L.email ?? <Missing key="e" what="e-mail-cím (jogszabály írja elő)" />],
    ["Tárhelyszolgáltató", L.hostingProvider ?? <Missing key="h" what="tárhelyszolgáltató neve, címe, elérhetősége" />],
  ];
  return (
    <>
      <PageHeader crumbs={[{ name: "Impresszum", path: "/impresszum" }]} title="Impresszum" />
      <section className="wrap pb-12 md:pb-16">
        <dl className="max-w-[60ch] divide-y divide-line border-y border-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-4 sm:grid-cols-[15rem_1fr]">
              <dt className="text-ink-soft">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
