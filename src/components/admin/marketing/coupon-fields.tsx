import type { Coupon } from "@prisma/client";
import { COUPON_TYPE_LABEL } from "@/domain/marketing/coupon";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { FormField } from "@/components/admin/kit/action-form";
import { SubNav, toDateInput } from "@/components/admin/kit/ui";

/** Kupon űrlapmezők (létrehozás és szerkesztés). A `prefix` biztosítja az egyedi mezőazonosítókat. */
export function CouponFields({ coupon, categories, prefix = "c" }: { coupon?: Coupon | null; categories: Array<{ id: string; name: string }>; prefix?: string }) {
  const id = (n: string) => `${prefix}-${n}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <FormField label="Kód" name="code" htmlFor={id("code")} required hint="Nagybetű, szám, kötőjel."><Input id={id("code")} name="code" defaultValue={coupon?.code} maxLength={32} autoCapitalize="characters" /></FormField>
      <FormField label="Típus" name="type" htmlFor={id("type")} required>
        <Select id={id("type")} name="type" defaultValue={coupon?.type ?? "PERCENT"}>{Object.entries(COUPON_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      </FormField>
      <FormField label="Érték" name="value" htmlFor={id("value")} required hint="% vagy nettó Ft; ingyenes szállításnál figyelmen kívül marad."><Input id={id("value")} name="value" type="number" min={0} step={1} defaultValue={coupon?.value ?? ""} /></FormField>
      <FormField label="Kampány" name="campaign" htmlFor={id("campaign")}><Input id={id("campaign")} name="campaign" defaultValue={coupon?.campaign ?? ""} maxLength={80} /></FormField>
      <FormField label="Min. rendelési érték (nettó Ft)" name="minOrderNet" htmlFor={id("minOrderNet")}><Input id={id("minOrderNet")} name="minOrderNet" type="number" min={0} defaultValue={coupon?.minOrderNet ?? ""} /></FormField>
      <FormField label="Felhasználási keret (db)" name="maxUses" htmlFor={id("maxUses")} hint="Üres = korlátlan"><Input id={id("maxUses")} name="maxUses" type="number" min={1} defaultValue={coupon?.maxUses ?? ""} /></FormField>
      <FormField label="Vásárlónként (db)" name="perUserLimit" htmlFor={id("perUserLimit")} hint="Üres = korlátlan"><Input id={id("perUserLimit")} name="perUserLimit" type="number" min={1} defaultValue={coupon?.perUserLimit ?? ""} /></FormField>
      <>
        <FormField label="Érvényes ettől" name="validFrom" htmlFor={id("validFrom")}><Input id={id("validFrom")} name="validFrom" type="date" defaultValue={toDateInput(coupon?.validFrom)} /></FormField>
        <FormField label="Érvényes eddig (a nap végéig)" name="validUntil" htmlFor={id("validUntil")}><Input id={id("validUntil")} name="validUntil" type="date" defaultValue={toDateInput(coupon?.validUntil)} /></FormField>
      </>
      <fieldset className="sm:col-span-2 lg:col-span-4">
        <legend className="text-sm font-medium text-graphite">Kategóriák (üres = minden termék)</legend>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {categories.map((c) => <Checkbox key={c.id} name="categoryIds" value={c.id} defaultChecked={coupon?.categoryIds.includes(c.id)} label={c.name} />)}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2 lg:col-span-4">
        <Checkbox name="b2cOnly" defaultChecked={coupon?.b2cOnly ?? true} label="Csak lakossági (partneri árral nem vonható össze)" />
        <Checkbox name="isActive" defaultChecked={coupon?.isActive ?? true} label="Aktív" />
      </div>
    </div>
  );
}

export function MarketingNav({ current }: { current: "kuponok" | "seo" | "konverzio" }) {
  return (
    <SubNav
      current={current}
      items={[
        { key: "kuponok", href: "/admin/marketing", label: "Kuponok" },
        { key: "seo", href: "/admin/marketing/seo", label: "SEO-állapot" },
        { key: "konverzio", href: "/admin/marketing/konverzio", label: "Konverzió és mérési terv" },
      ]}
    />
  );
}
