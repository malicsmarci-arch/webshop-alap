import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { listPriceLists } from "@/server/services/admin/pricelists";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { DemoBadge } from "@/components/ui/badge";
import { Checkbox, Input, Textarea } from "@/components/ui/form";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { Section } from "@/components/admin/kit/ui";
import { formatDate } from "@/lib/format";
import { createPriceListAction } from "./actions";

export const metadata: Metadata = { title: "Partneri árlisták" };

export default async function PriceListsPage() {
  await requireStaff("pricing:write");
  const lists = await listPriceLists();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kereskedelem"
        title="Partneri árlisták"
        description="Árazási sorrend partnernél: tételes fix ár → kategória-kedvezmény → alap kedvezmény; a mennyiségi lépcsővel nem halmozódik, a vevőre kedvezőbb érvényes."
      />
      {lists.length === 0 ? <EmptyState title="Még nincs árlista" /> : (
        <Table>
          <caption className="sr-only">Árlisták</caption>
          <thead><tr><th scope="col">Név</th><th scope="col" className="text-right">Alap kedvezmény</th><th scope="col" className="text-right">Tételes árak</th><th scope="col" className="text-right">Partnerek</th><th scope="col">Módosítva</th></tr></thead>
          <tbody>
            {lists.map((l) => (
              <tr key={l.id}>
                <td><Link href={`/admin/arlistak/${l.id}`} className="font-medium text-ink hover:underline">{l.name}</Link>{l.isDemo && <span className="ml-2"><DemoBadge label="DEMÓ" /></span>}{l.description && <div className="text-xs text-muted">{l.description}</div>}</td>
                <td className="text-right tabular">{l.defaultDiscountPct}%</td>
                <td className="text-right tabular">{l._count.entries}</td>
                <td className="text-right tabular">{l._count.accounts}</td>
                <td className="text-muted">{formatDate(l.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Section title="Új árlista" description="A kedvezmények itt rögzített, adminban jóváhagyott értékek – nem valós ajánlatok, amíg nincs üzleti döntés.">
        <ActionForm action={createPriceListAction} className="grid gap-4 md:grid-cols-2">
          <FormField label="Név" name="name" htmlFor="name" required><Input id="name" name="name" maxLength={120} /></FormField>
          <FormField label="Alap kedvezmény (%)" name="defaultDiscountPct" htmlFor="defaultDiscountPct" required hint="0–60 %"><Input id="defaultDiscountPct" name="defaultDiscountPct" type="number" min={0} max={60} step={0.5} defaultValue={0} /></FormField>
          <FormField label="Leírás" name="description" htmlFor="description" className="md:col-span-2"><Textarea id="description" name="description" className="min-h-16" maxLength={500} /></FormField>
          <Checkbox name="isDemo" defaultChecked label="DEMÓ árlista (nem jóváhagyott üzleti feltétel)" />
          <div className="md:col-span-2"><SubmitButton pendingLabel="Létrehozás…">Árlista létrehozása</SubmitButton></div>
        </ActionForm>
      </Section>
    </div>
  );
}
