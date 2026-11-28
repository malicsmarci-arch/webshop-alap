import type { Metadata } from "next";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { Breadcrumbs, PageHeader } from "@/components/ui/misc";
import { ActionForm, SubmitButton } from "@/components/admin/kit/action-form";
import { ContentFields } from "@/components/admin/tartalom/content-fields";
import { createContentAction } from "../actions";

export const metadata: Metadata = { title: "Új tartalomoldal" };

export default async function NewContentPage() {
  const user = await requireStaff("content:write");
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Tartalomkezelés", href: "/admin/tartalom" }, { label: "Új oldal" }]} />
      <PageHeader eyebrow="Tartalom" title="Új oldal" />
      <ActionForm action={createContentAction} className="space-y-4">
        <ContentFields canOverrideClaims={hasPerm(user, "claims:verify")} />
        <SubmitButton pendingLabel="Mentés…">Mentés</SubmitButton>
      </ActionForm>
    </div>
  );
}
