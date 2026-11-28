import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { listSettings, shippingConfig } from "@/server/services/admin/settings";
import { PageHeader } from "@/components/ui/misc";
import { DemoBadge } from "@/components/ui/badge";
import { Checkbox, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { SubNav, sp, type SearchParams } from "@/components/admin/kit/ui";
import { ShippingPanel } from "@/components/admin/beallitasok/shipping";
import { formatDate } from "@/lib/format";
import { settingAction } from "./actions";

export const metadata: Metadata = { title: "Beállítások" };

const TABS = [
  { key: "szallitas", label: "Szállítás" },
  { key: "altalanos", label: "Általános" },
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff("settings:write");
  const qs = await searchParams;
  const tab = TABS.find((t) => t.key === sp(qs, "resz"))?.key ?? "szallitas";

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Rendszer" title="Szállítás és általános beállítások" description="Minden díj és tarifa adminban rögzített érték – a rendszer nem talál ki árat. A DEMÓ jelölésű értékek helykitöltők." />
      <SubNav current={tab} items={TABS.map((t) => ({ key: t.key, label: t.label, href: `/admin/beallitasok?resz=${t.key}` }))} />
      {tab === "szallitas" && <ShippingPanel cfg={await shippingConfig()} />}
      {tab === "altalanos" && <GeneralPanel settings={await listSettings()} />}
    </div>
  );
}

function GeneralPanel({ settings }: { settings: Awaited<ReturnType<typeof listSettings>> }) {
  return (
    <div className="space-y-4">
      <Notice kind="info">Számértéknél számot, szövegesnél szöveget adjon meg. A bizonylatszám-számlálók itt nem szerkeszthetők.</Notice>
      <ul className="space-y-3">
        {settings.map((s) => {
          const id = `set-${s.key.replace(/[^a-z0-9]/gi, "-")}`;
          const display = typeof s.value === "string" ? s.value : JSON.stringify(s.value);
          return (
            <li key={s.key} className="rounded-[var(--radius-lg)] border border-line bg-white/70 p-4">
              <p className="mb-2 flex flex-wrap items-center gap-2 text-sm"><code className="font-medium text-ink">{s.key}</code>{s.isPlaceholder && <DemoBadge label="DEMÓ érték" />}{s.missing && <span className="text-xs text-muted">(alapértelmezés, még nincs mentve)</span>}{s.updatedAt && <span className="text-xs text-muted">módosítva: {formatDate(s.updatedAt, true)}</span>}</p>
              <ActionForm action={settingAction} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="key" value={s.key} />
                <FormField label={s.description ?? s.key} name="value" htmlFor={id} className="min-w-64 flex-1"><Input id={id} name="value" defaultValue={display} inputMode={typeof s.value === "number" ? "decimal" : undefined} /></FormField>
                <Checkbox name="isPlaceholder" defaultChecked={s.isPlaceholder} label="DEMÓ / helykitöltő" className="mb-3" />
                <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
              </ActionForm>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
