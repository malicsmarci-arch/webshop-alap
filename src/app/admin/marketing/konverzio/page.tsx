import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { conversionReport } from "@/server/services/admin/marketing";
import { PageHeader, Table } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { Section } from "@/components/admin/kit/ui";
import { MarketingNav } from "@/components/admin/marketing/coupon-fields";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Marketing – konverzió" };

const pctText = (v: number | null) => (v === null ? "–" : `${v.toLocaleString("hu-HU")}%`);

export default async function ConversionPage() {
  await requireStaff("marketing:read");
  const r = await conversionReport(30);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Marketing" title="Konverzió és mérési terv" description="Első feles, anonim eseménynapló (GA4-kompatibilis eseménynevek). Külső analitika csak hozzájárulással és jóváhagyott Measurement ID-val kapcsolható." />
      <MarketingNav current="konverzio" />
      <Notice kind="demo" title="TESZT adatok">Fejlesztői környezetben minden esemény TESZT jelölésű (a seed szintetikus eseményeket is tartalmaz) – üzleti döntéshez nem használható. Összes rögzített esemény: {r.totalAll.toLocaleString("hu-HU")}.</Notice>

      <div className="grid gap-6 lg:grid-cols-2">
        {r.funnels.map((f) => {
          const max = Math.max(1, ...f.steps.map((s) => s.count));
          return (
            <Section key={f.title} title={f.title} description={`Utolsó ${r.days} nap, eseményszám alapján.`}>
              <ol className="space-y-3">
                {f.steps.map((s, i) => (
                  <li key={s.name}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span><span className="text-muted tabular">{i + 1}.</span> {s.label} <code className="text-xs text-muted">{s.name}</code></span>
                      <span className="tabular font-medium">{s.count.toLocaleString("hu-HU")}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-paper-2" aria-hidden><div className="h-full rounded-full bg-oak" style={{ width: `${(s.count / max) * 100}%` }} /></div>
                    {i > 0 && <p className="mt-0.5 text-xs text-muted">Előző lépéshez: {pctText(s.ofPrev)} · első lépéshez: {pctText(s.ofFirst)}</p>}
                  </li>
                ))}
              </ol>
            </Section>
          );
        })}
      </div>

      <Section title="Dokumentált mérési terv" description={`Események és darabszám az utolsó ${r.days} napban. Az egyedi munkamenet anonim azonosító alapján számolt.`}>
        <Table>
          <thead><tr><th scope="col">Esemény</th><th scope="col">Jelentés</th><th scope="col">Kiváltó művelet</th><th scope="col" className="text-right">Darab (30 nap)</th><th scope="col" className="text-right">Munkamenet</th></tr></thead>
          <tbody>
            {r.plan.map((e) => (
              <tr key={e.name}>
                <td><code className="text-xs">{e.name}</code></td>
                <td>{e.label}</td>
                <td className="text-muted">{e.trigger}</td>
                <td className="text-right tabular">{e.count === 0 ? <span className="text-muted">0</span> : e.count.toLocaleString("hu-HU")}</td>
                <td className="text-right tabular">{e.sessions.toLocaleString("hu-HU")}</td>
              </tr>
            ))}
          </tbody>
        </Table>
        {r.other.length > 0 && <p className="mt-3 text-xs text-muted">Egyéb rögzített események: {r.other.map((o) => `${o.name} (${o.count})`).join(", ")}</p>}
      </Section>

      <Section title="Legutóbbi események" description="Személyes adat nélkül: a munkamenet-azonosító rövidítve jelenik meg.">
        <Table>
          <thead><tr><th scope="col">Időpont</th><th scope="col">Esemény</th><th scope="col">Útvonal</th><th scope="col">Munkamenet</th><th scope="col">Jelölés</th></tr></thead>
          <tbody>
            {r.recent.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap text-muted">{formatDate(e.createdAt, true)}</td>
                <td><code className="text-xs">{e.name}</code></td>
                <td className="text-xs">{e.path ?? "–"}</td>
                <td className="text-xs text-muted">{e.sessionId ?? "–"}</td>
                <td>{e.isTest ? <Badge tone="demo">TESZT</Badge> : <Badge tone="danger">éles</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>
    </div>
  );
}
