import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { getReturn } from "@/server/services/admin/returns";
import { RETURN_STATUS_LABEL, RETURN_TYPE_LABEL, type ReturnStatus } from "@/domain/returns/status";
import { Breadcrumbs, PageHeader, Table } from "@/components/ui/misc";
import { Checkbox, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { KeyValues, Section } from "@/components/admin/kit/ui";
import { ReturnStatusBadge, ReturnTypeBadge } from "@/components/admin/visszaru/labels";
import { formatDate, formatHuf } from "@/lib/format";
import { changeReturnStatusAction, resolutionAction } from "../actions";

export const metadata: Metadata = { title: "Visszáru / reklamáció" };

export default async function ReturnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff("orders:read");
  const { id } = await params;
  const data = await getReturn(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const { request: r, items, stockMoves, history, allowed } = data;
  const canWrite = hasPerm(user, "returns:write");

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Visszáru és reklamáció", href: "/admin/visszaru" }, { label: r.number }]} />
      <PageHeader eyebrow={RETURN_TYPE_LABEL[r.type]} title={r.number} description={<span className="flex flex-wrap items-center gap-2"><ReturnTypeBadge type={r.type} /><ReturnStatusBadge status={r.status} /><span className="text-sm">Beérkezett: {formatDate(r.createdAt, true)}</span></span>} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Section title="Bejelentés">
            <KeyValues
              items={[
                ["Rendelés", <Link key="o" className="link" href={`/admin/rendelesek/${r.order.id}`}>{r.order.number}</Link>],
                ["Ügyfél", `${r.order.customerName} · ${r.order.email}`],
                ["Típus", RETURN_TYPE_LABEL[r.type]],
                ["Utolsó módosítás", formatDate(r.updatedAt, true)],
              ]}
            />
            <p className="mt-4 rounded-[var(--radius-md)] bg-paper-2 p-3 text-sm whitespace-pre-line">{r.reason}</p>
            {r.type === "RETURN" && <p className="mt-2 text-xs text-muted">Elállásnál a méretre szabott termékekre vonatkozó kivételt az ÁSZF (jogász által véglegesítendő) rögzíti.</p>}
          </Section>

          <Section title="Érintett tételek">
            <Table>
              <thead><tr><th scope="col">Tétel</th><th scope="col" className="text-right">Visszaküldött</th><th scope="col" className="text-right">Rendelt</th><th scope="col" className="text-right">Egységár (nettó)</th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.orderItemId}>
                    <td>{it.orderItem ? <><div>{it.orderItem.name}</div><div className="text-xs text-muted">{it.orderItem.sku}</div></> : <span className="text-rust">Ismeretlen tétel</span>}</td>
                    <td className="text-right tabular">{it.quantity}</td>
                    <td className="text-right tabular">{it.orderItem?.quantity ?? "–"}</td>
                    <td className="text-right tabular whitespace-nowrap">{it.orderItem ? formatHuf(it.orderItem.unitPriceNet) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Section>

          <Section title="Készletmozgások" description="A visszaérkezéskor rögzített RETURN / SCRAP mozgások (hivatkozás: RMA-szám).">
            {stockMoves.length === 0 ? <p className="text-sm text-muted">Nincs készletmozgás.</p> : (
              <ul className="space-y-1 text-sm">{stockMoves.map((m) => <li key={m.id} className="tabular">{formatDate(m.createdAt, true)} · {m.type === "RETURN" ? "Visszavételezés" : m.type === "SCRAP" ? "Selejtezés" : m.type} · {m.quantity > 0 ? `+${m.quantity}` : m.quantity} db{m.note && ` · ${m.note}`}</li>)}</ul>
            )}
          </Section>

          <Section title="Előzmények">
            {history.length === 0 ? <p className="text-sm text-muted">Nincs naplózott módosítás.</p> : (
              <ol className="space-y-2 text-sm">
                {history.map((h) => {
                  const a = (h.after ?? {}) as Record<string, unknown>;
                  return <li key={h.id}><span className="text-muted">{formatDate(h.createdAt, true)} · {h.actor?.name ?? "rendszer"}:</span> {h.action === "return.status" ? `→ ${RETURN_STATUS_LABEL[a.status as ReturnStatus] ?? a.status}` : h.action === "return.create" ? "rögzítve" : "megoldás módosítva"}</li>;
                })}
              </ol>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          {canWrite && allowed.length > 0 ? (
            <Section title="Állapotváltás" description="Elutasításhoz, visszatérítéshez és lezáráshoz kötelező a döntés leírása.">
              <ActionForm action={changeReturnStatusAction} className="space-y-4" confirm="Biztosan módosítja a kérelem állapotát?">
                <input type="hidden" name="id" value={r.id} />
                <FormField label="Új állapot" name="to" htmlFor="to" required>
                  <Select id="to" name="to" defaultValue=""><option value="" disabled>Válasszon…</option>{allowed.map((s) => <option key={s} value={s}>{RETURN_STATUS_LABEL[s]}</option>)}</Select>
                </FormField>
                {allowed.includes("RECEIVED") && (
                  <fieldset className="space-y-2 rounded-[var(--radius-md)] border border-line p-3">
                    <legend className="px-1 text-sm font-medium text-graphite">Készletkezelés visszaérkezéskor</legend>
                    <label className="flex items-start gap-2 text-sm"><input type="radio" name="stockAction" value="none" defaultChecked className="mt-1 accent-[var(--color-oak-dark)]" /> Nincs készletmozgás</label>
                    <label className="flex items-start gap-2 text-sm"><input type="radio" name="stockAction" value="RETURN" className="mt-1 accent-[var(--color-oak-dark)]" /> Visszavételezés készletre (értékesíthető)</label>
                    <label className="flex items-start gap-2 text-sm"><input type="radio" name="stockAction" value="SCRAP" className="mt-1 accent-[var(--color-oak-dark)]" /> Selejtezés (sérült áru)</label>
                    <p className="text-xs text-muted">Csak „Áru visszaérkezett” állapotnál érvényes.</p>
                  </fieldset>
                )}
                <FormField label="Döntés / megoldás" name="resolution" htmlFor="resolution" hint="Az ügyfél értesítésében is megjelenik."><Textarea id="resolution" name="resolution" defaultValue={r.resolution ?? ""} className="min-h-20" maxLength={2000} /></FormField>
                <Checkbox name="notify" defaultChecked label="Ügyfél értesítése (demó postafiókba kerül, nem megy ki)" />
                <SubmitButton pendingLabel="Mentés…">Állapot módosítása</SubmitButton>
              </ActionForm>
            </Section>
          ) : (
            <Notice kind="info">{allowed.length === 0 ? "A kérelem lezárt állapotban van." : "Az állapot módosításához „returns:write” jogosultság kell."}</Notice>
          )}

          <Section title="Megoldás">
            {canWrite ? (
              <ActionForm action={resolutionAction} className="space-y-3">
                <input type="hidden" name="id" value={r.id} />
                <FormField label="Megoldás leírása" name="resolution" htmlFor="resolution2"><Textarea id="resolution2" name="resolution" defaultValue={r.resolution ?? ""} maxLength={2000} /></FormField>
                <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
              </ActionForm>
            ) : <p className="text-sm whitespace-pre-line">{r.resolution ?? "–"}</p>}
          </Section>
        </div>
      </div>
    </div>
  );
}
