import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { listIntegrations } from "@/server/services/admin/integrations";
import { LIVE_LOCKED_MESSAGE, MODE_LABEL } from "@/domain/integrations/modes";
import { PageHeader } from "@/components/ui/misc";
import { Badge, type Tone } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { formatDate } from "@/lib/format";
import { integrationModeAction, integrationPrimaryAction } from "./actions";

export const metadata: Metadata = { title: "Integrációk" };

const MODE_TONE: Record<string, Tone> = { DISABLED: "neutral", MOCK: "demo", SANDBOX: "info", LIVE: "danger" };
const ORIGIN_LABEL = { local: "Saját kód", mock: "Szimulált (mock)", external: "Külső szolgáltató" } as const;
const STATUS_LABEL = { ready: "Megvalósítva", not_configured: "Nincs konfigurálva / adapter nincs", disabled: "Letiltva" } as const;

export default async function IntegrationsPage() {
  const user = await requireStaff("integrations:read");
  const groups = await listIntegrations();
  const canWrite = hasPerm(user, "integrations:write");

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Rendszer" title="Integrációk" description="Fizetés, számlázás, szállítás, e-mail, vizualizáció és analitika szolgáltatói. Fejlesztői környezetben minden mock / helyi megvalósítással fut." />
      <Notice kind="warning" title="Éles (LIVE) mód zárolva">
        {LIVE_LOCKED_MESSAGE} Titkos kulcsot az admin soha nem jelenít meg és nem tárol: csak azt látja, hogy a szükséges környezeti változó be van-e állítva.
      </Notice>

      {groups.map((g) => (
        <section key={g.category} aria-labelledby={`g-${g.category}`} className="space-y-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 id={`g-${g.category}`} className="text-xl">{g.label}</h2>
            <code className="text-xs text-muted">{g.category}</code>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {g.items.map((it) => (
              <article key={it.id} className="rounded-[var(--radius-lg)] border border-line bg-white/70 p-4 md:p-5">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-medium text-ink">{it.meta.name}</h3>
                    <p className="text-xs text-muted"><code>{it.provider}</code> · {ORIGIN_LABEL[it.meta.origin]} · {STATUS_LABEL[it.meta.status]}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={MODE_TONE[it.mode]}>{MODE_LABEL[it.mode]}</Badge>
                    {it.isPrimary && <Badge tone="dark">Elsődleges</Badge>}
                  </div>
                </header>
                <p className="mt-3 text-sm text-graphite">{it.meta.notes}</p>
                {it.note && <p className="mt-1 text-xs text-muted">Megjegyzés: {it.note}</p>}
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div><dt className="text-muted">Titok (környezeti változó)</dt><dd className="mt-0.5">{it.envVar ? <><code>{it.envVar}</code> · {it.envConfigured ? <Badge tone="success">beállítva</Badge> : <Badge tone="neutral">nincs beállítva</Badge>}</> : "Nem szükséges"}</dd></div>
                  <div><dt className="text-muted">Dokumentáció</dt><dd className="mt-0.5">{it.meta.docsUrl ? <a className="link break-all" href={it.meta.docsUrl} target="_blank" rel="noopener noreferrer">{it.meta.docsUrl}</a> : "–"}</dd></div>
                  <div><dt className="text-muted">Utolsó ellenőrzés</dt><dd className="mt-0.5">{it.lastCheckAt ? `${formatDate(it.lastCheckAt, true)} · ${it.lastStatus ?? ""}` : it.lastStatus ?? "–"}</dd></div>
                  <div><dt className="text-muted">Módosítva</dt><dd className="mt-0.5">{formatDate(it.updatedAt, true)}</dd></div>
                </dl>
                {canWrite && (
                  <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
                    <ActionForm action={integrationModeAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={it.id} />
                      <FormField label="Üzemmód" name="mode" htmlFor={`mode-${it.id}`}>
                        <Select id={`mode-${it.id}`} name="mode" defaultValue={it.mode} className="h-9 w-48">
                          {it.selectableModes.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
                          {!it.selectableModes.includes(it.mode) && <option value={it.mode}>{MODE_LABEL[it.mode]}</option>}
                          <option value="LIVE" disabled>Éles – zárolva</option>
                        </Select>
                      </FormField>
                      <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
                    </ActionForm>
                    {!it.isPrimary && it.mode !== "DISABLED" && (
                      <ActionForm action={integrationPrimaryAction}>
                        <input type="hidden" name="id" value={it.id} />
                        <SubmitButton size="sm" variant="ghost">Legyen elsődleges</SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                )}
                {it.meta.origin === "external" && (
                  <p className="mt-3 flex items-start gap-1.5 text-xs text-muted"><Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />Élesítés csak szerződés, hitelesítő adatok és írásos jóváhagyás után, külön kiadásban.</p>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
