import { FormField } from "@/components/admin/ops/action-form";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { PRODUCT_STATUS_LABEL, SELL_UNIT_LABEL } from "./labels";

export interface ProductCoreValues {
  name?: string;
  slug?: string;
  sku?: string;
  status?: string;
  categoryId?: string;
  brand?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  sellUnit?: string;
  unitsPerPack?: number;
  vatRate?: number;
  isDemo?: boolean;
  sortOrder?: number;
}

/** Termék alapadat-mezők (létrehozás és szerkesztés). */
export function ProductCoreFields({ v, categories }: { v: ProductCoreValues; categories: Array<{ id: string; name: string }> }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <FormField label="Terméknév" name="name" required className="md:col-span-2"><Input id="name" name="name" defaultValue={v.name} maxLength={160} /></FormField>
      <FormField label="URL-azonosító (slug)" name="slug" hint="Üresen hagyva a névből képezzük. Csak kisbetű, szám, kötőjel."><Input id="slug" name="slug" defaultValue={v.slug} maxLength={80} /></FormField>
      <FormField label="Cikkszám (SKU)" name="sku" required><Input id="sku" name="sku" defaultValue={v.sku} maxLength={40} className="uppercase" /></FormField>
      <FormField label="Márka / gyártó" name="brand"><Input id="brand" name="brand" defaultValue={v.brand ?? ""} maxLength={80} /></FormField>
      <FormField label="Állapot" name="status" required hint="Csak „Aktív” termék jelenik meg a webshopban.">
        <Select id="status" name="status" defaultValue={v.status ?? "DRAFT"}>{Object.entries(PRODUCT_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </FormField>
      <FormField label="Kategória" name="categoryId" required>
        <Select id="categoryId" name="categoryId" defaultValue={v.categoryId ?? categories[0]?.id}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
      </FormField>
      <FormField label="Rövid leírás" name="shortDescription" className="md:col-span-2" hint="Csak igazolható állítás szerepeljen (pl. egészségügyi vagy biztonsági hatás csak dokumentummal).">
        <Textarea id="shortDescription" name="shortDescription" defaultValue={v.shortDescription ?? ""} maxLength={400} className="min-h-20" />
      </FormField>
      <FormField label="Leírás (markdown)" name="description" className="md:col-span-2"><Textarea id="description" name="description" defaultValue={v.description ?? ""} maxLength={8000} className="min-h-44 font-mono text-sm" /></FormField>
      <FormField label="Értékesítési egység" name="sellUnit">
        <Select id="sellUnit" name="sellUnit" defaultValue={v.sellUnit ?? "PIECE"}>{Object.entries(SELL_UNIT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </FormField>
      <FormField label="Darab / csomag" name="unitsPerPack"><Input id="unitsPerPack" name="unitsPerPack" type="number" min={1} defaultValue={v.unitsPerPack ?? 1} /></FormField>
      <FormField label="ÁFA-kulcs (%)" name="vatRate"><Input id="vatRate" name="vatRate" type="number" min={0} max={27} defaultValue={v.vatRate ?? 27} /></FormField>
      <FormField label="Sorrend" name="sortOrder"><Input id="sortOrder" name="sortOrder" type="number" min={0} defaultValue={v.sortOrder ?? 0} /></FormField>
      <div className="flex flex-wrap gap-x-6 gap-y-3 md:col-span-2">
        <Checkbox name="isDemo" defaultChecked={v.isDemo ?? true} label="DEMÓ termékadat (fiktív)" />
      </div>
    </div>
  );
}
