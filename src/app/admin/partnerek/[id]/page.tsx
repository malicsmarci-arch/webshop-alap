import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { getPartner } from "@/server/services/admin/partners";
import { listPriceLists } from "@/server/services/admin/pricelists";
import { PARTNER_ACTION_LABEL, PARTNER_MEMBER_ROLE_LABEL, PARTNER_STATUS_LABEL, PARTNER_TRANSITIONS, PARTNER_TYPE_LABEL, type PartnerStatus } from "@/domain/partners/status";
import { Breadcrumbs, PageHeader, Table } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { KeyValues, Section } from "@/components/admin/kit/ui";
import { PartnerStatusBadge } from "@/components/admin/partnerek/labels";
import { OrderStatusBadge, addressLines } from "@/components/admin/rendelesek/labels";
import { formatDate, formatHuf } from "@/lib/format";
import { partnerCommercialAction, partnerNotesAction, partnerStatusAction } from "../actions";

export const metadata: Metadata = { title: "B2B partner" };

export default async function PartnerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff("partners:read");
  const { id } = await params;
  const data = await getPartner(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const { partner: p, approverName, history } = data;
  const canApprove = hasPerm(user, "partners:approve");
  const canPricing = hasPerm(user, "pricing:write");
  const priceLists = canPricing ? await listPriceLists() : [];
  const next = PARTNER_TRANSITIONS[p.status as PartnerStatus];

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "B2B partnerek", href: "/admin/partnerek" }, { label: p.companyName }]} />
      <PageHeader eyebrow={PARTNER_TYPE_LABEL[p.type] ?? p.type} title={p.companyName} description={<span className="flex flex-wrap items-center gap-2"><PartnerStatusBadge status={p.status} />{p.isDemo && <DemoBadge label="DEMÓ / fiktív cég" />}</span>} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Section title="Cégadatok">
            <KeyValues
              cols={3}
              items={[
                ["Adószám", p.taxNumber],
                ["EU adószám", p.euVatNumber ?? "–"],
                ["Cégjegyzékszám", p.registrationNumber ?? "–"],
                ["Weboldal", p.website ?? "–"],
                ["Számlázási cím", addressLines(p.billingAddress).join(", ") || "–"],
                ["Regisztrált", formatDate(p.createdAt)],
                ["Jóváhagyva", p.approvedAt ? `${formatDate(p.approvedAt)}${approverName ? ` · ${approverName}` : ""}` : "–"],
                ["Árlista", p.priceList ? (canPricing ? <Link key="pl" className="link" href={`/admin/arlistak/${p.priceList.id}`}>{p.priceList.name}</Link> : p.priceList.name) : "Nincs (listaár)"],
                ["Fizetési határidő", p.paymentTermsDays > 0 ? `${p.paymentTermsDays} nap (átutalás)` : "Előre fizetés"],
              ]}
            />
          </Section>

          <Section title={`Ügyintézők (${p.members.length})`} description="A partneri szerepkörök: cégadmin (cégadatok, ügyintézők), beszerző (rendelés, ajánlatkérés), megtekintő.">
            {p.members.length === 0 ? <p className="text-sm text-muted">Nincs ügyintéző.</p> : (
              <Table>
                <thead><tr><th scope="col">Név</th><th scope="col">E-mail</th><th scope="col">Szerepkör</th><th scope="col">Utolsó belépés</th></tr></thead>
                <tbody>{p.members.map((m) => <tr key={m.id}><td>{m.user.name}{!m.user.isActive && <Badge className="ml-2">inaktív</Badge>}</td><td>{m.user.email}</td><td><Badge tone={m.role === "ADMIN" ? "dark" : "neutral"}>{PARTNER_MEMBER_ROLE_LABEL[m.role] ?? m.role}</Badge></td><td className="text-muted">{formatDate(m.user.lastLoginAt, true)}</td></tr>)}</tbody>
              </Table>
            )}
          </Section>

          <Section title="Partneri dokumentumok" description="Szerződések, árlisták, ajánlatok. A feltöltött fájlok csak jogosultság-ellenőrzés után tölthetők le.">
            {p.documents.length === 0 ? <p className="text-sm text-muted">Nincs dokumentum.</p> : (
              <ul className="space-y-2 text-sm">
                {p.documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2 last:border-0">
                    <span><span className="font-medium">{d.title}</span> <Badge className="ml-1">{d.kind}</Badge></span>
                    <span className="text-muted">{d.upload ? <a className="link" href={`/api/uploads/${d.upload.id}`}>{d.upload.originalName ?? "Letöltés"}</a> : "nincs csatolt fájl"} · {formatDate(d.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <div className="grid gap-6">
            <Section title="Legutóbbi rendelések">
              {p.orders.length === 0 ? <p className="text-sm text-muted">Nincs rendelés.</p> : <ul className="space-y-2 text-sm">{p.orders.map((o) => <li key={o.id} className="flex items-center justify-between gap-2"><Link className="link" href={`/admin/rendelesek/${o.id}`}>{o.number}</Link><span className="flex items-center gap-2"><span className="tabular">{formatHuf(o.totalGross)}</span><OrderStatusBadge status={o.status} /></span></li>)}</ul>}
            </Section>
          </div>

          <Section title="Előzmények (auditnapló)">
            {history.length === 0 ? <p className="text-sm text-muted">Nincs naplózott módosítás.</p> : (
              <ol className="space-y-1.5 text-sm">{history.map((h) => <li key={h.id}><span className="text-muted">{formatDate(h.createdAt, true)} · {h.actor?.name ?? "rendszer"}:</span> {h.action}{h.action.startsWith("partner.") && h.after && typeof h.after === "object" && "status" in h.after ? ` → ${PARTNER_STATUS_LABEL[(h.after as { status: PartnerStatus }).status]}` : ""}</li>)}</ol>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Jóváhagyás" description="Az ügyintézők értesítést kapnak (demó postafiók – nem megy ki).">
            {!canApprove ? <Notice kind="info">Jóváhagyáshoz „partners:approve” jogosultság kell.</Notice> : next.length === 0 ? <p className="text-sm text-muted">Nincs elérhető művelet.</p> : (
              <ActionForm action={partnerStatusAction} className="space-y-3" confirm="Biztosan végrehajtja a műveletet a partnerfiókon?">
                <input type="hidden" name="id" value={p.id} />
                <FormField label="Indoklás" name="reason" htmlFor="reason" hint="Elutasításnál és felfüggesztésnél kötelező; az értesítésben is megjelenik."><Textarea id="reason" name="reason" className="min-h-20" maxLength={1000} /></FormField>
                <div className="flex flex-wrap gap-2">
                  {next.map((s) => <SubmitButton key={s} name="to" value={s} size="sm" variant={s === "APPROVED" ? "primary" : s === "SUSPENDED" ? "danger" : "outline"} pendingLabel="Folyamatban…">{PARTNER_ACTION_LABEL[s as Exclude<PartnerStatus, "PENDING">]}</SubmitButton>)}
                </div>
              </ActionForm>
            )}
          </Section>

          {canPricing && (
            <Section title="Kereskedelmi feltételek" description="Árlista és átutalásos fizetési határidő.">
              <ActionForm action={partnerCommercialAction} className="space-y-3">
                <input type="hidden" name="id" value={p.id} />
                <FormField label="Árlista" name="priceListId" htmlFor="priceListId">
                  <Select id="priceListId" name="priceListId" defaultValue={p.priceListId ?? ""}>
                    <option value="">Nincs (listaár)</option>
                    {priceLists.map((pl) => <option key={pl.id} value={pl.id}>{pl.name}{pl.isDemo ? " – DEMÓ" : ""}</option>)}
                  </Select>
                </FormField>
                <FormField label="Fizetési határidő (nap)" name="paymentTermsDays" htmlFor="paymentTermsDays" hint="0 = előre fizetés. Halasztott fizetés csak hitelbírálat után."><Input id="paymentTermsDays" name="paymentTermsDays" type="number" min={0} max={90} defaultValue={p.paymentTermsDays} /></FormField>
                <SubmitButton size="sm">Mentés</SubmitButton>
              </ActionForm>
            </Section>
          )}

          <Section title="Belső megjegyzés" description="Csak munkatársak látják.">
            {canApprove ? (
              <ActionForm action={partnerNotesAction} className="space-y-3">
                <input type="hidden" name="id" value={p.id} />
                <FormField label="Megjegyzés" name="notes" htmlFor="notes"><Textarea id="notes" name="notes" defaultValue={p.notes ?? ""} maxLength={4000} /></FormField>
                <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
              </ActionForm>
            ) : <p className="text-sm whitespace-pre-line">{p.notes ?? "–"}</p>}
          </Section>
        </div>
      </div>
    </div>
  );
}
