import type { ContentPage } from "@prisma/client";
import { SEO_LIMITS, THIN_CONTENT_MIN_CHARS } from "@/domain/marketing/seo";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { FormField } from "@/components/admin/kit/action-form";

export function ContentFields({ page, canOverrideClaims }: { page?: ContentPage | null; canOverrideClaims: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <FormField label="Cím" name="title" htmlFor="title" required><Input id="title" name="title" defaultValue={page?.title} maxLength={160} /></FormField>
        <FormField label="Kivonat" name="excerpt" htmlFor="excerpt" hint="Listaoldalakon és megosztáskor jelenik meg."><Textarea id="excerpt" name="excerpt" defaultValue={page?.excerpt ?? ""} className="min-h-16" maxLength={400} /></FormField>
        <FormField label="Szöveg (Markdown)" name="body" htmlFor="body" required hint={`## Alcím, **kiemelés**, - lista, > idézet. HTML nem engedélyezett. Útmutató / landing oldalnál legalább ${THIN_CONTENT_MIN_CHARS} karakter ajánlott.`}>
          <Textarea id="body" name="body" defaultValue={page?.body ?? ""} className="min-h-[28rem] font-mono text-sm leading-relaxed" />
        </FormField>
        <Notice kind="warning" title="Termékállítások">
          Egészségügyi és biztonsági állítás (pl. „allergiamentes”, „gyógyít”, „klinikailag igazolt”, „vegán”) igazoló dokumentum nélkül nem menthető.
        </Notice>
        {canOverrideClaims && (
          <Checkbox name="allowEducational" label="Szakmai magyarázó szöveg: a találatok nem termékállítások (pl. „mi a HEMA-allergia?”). A felelős jóváhagyás az auditnaplóba kerül." />
        )}
      </div>
      <div className="space-y-4">
        <FormField label="Típus" name="type" htmlFor="type" required>
          <Select id="type" name="type" defaultValue={page?.type ?? "GUIDE"}><option value="GUIDE">Útmutató (/utmutatok/…)</option><option value="LANDING">Landing oldal</option><option value="PAGE">Statikus oldal (/info/…)</option></Select>
        </FormField>
        <FormField label="URL-azonosító (slug)" name="slug" htmlFor="slug" required hint="pl. tv-fal-otletek"><Input id="slug" name="slug" defaultValue={page?.slug} maxLength={120} /></FormField>
        <FormField label={`SEO cím (max. ${SEO_LIMITS.titleMax} karakter)`} name="seoTitle" htmlFor="seoTitle" hint="Üresen a cím jelenik meg."><Input id="seoTitle" name="seoTitle" defaultValue={page?.seoTitle ?? ""} maxLength={120} /></FormField>
        <FormField label={`Meta leírás (${SEO_LIMITS.descriptionMin}–${SEO_LIMITS.descriptionMax} karakter)`} name="seoDescription" htmlFor="seoDescription"><Textarea id="seoDescription" name="seoDescription" defaultValue={page?.seoDescription ?? ""} className="min-h-24" maxLength={320} /></FormField>
        <FormField label="Kulcsszavak" name="keywords" htmlFor="keywords" hint="Vesszővel elválasztva."><Textarea id="keywords" name="keywords" defaultValue={page?.keywords.join(", ") ?? ""} className="min-h-16" /></FormField>
        <FormField label="Szerző" name="authorName" htmlFor="authorName"><Input id="authorName" name="authorName" defaultValue={page?.authorName ?? ""} maxLength={120} /></FormField>
        <Checkbox name="isPublished" defaultChecked={page?.isPublished ?? false} label="Publikált" />
      </div>
    </div>
  );
}
