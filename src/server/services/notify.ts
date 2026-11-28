import "server-only";
import { staffCan, type Permission, type StaffRole } from "@/domain/auth/permissions";
import { sendTemplated } from "@/integrations/email";
import { db } from "../db";

/**
 * Belső értesítés a jogosult munkatársaknak (dev-outbox: semmit nem küld ki).
 * Ha van megadott felelős (pl. projekt-assignee), csak neki megy.
 */
export async function notifyStaff(
  perm: Permission,
  template: string,
  subject: string,
  paragraphs: string[],
  opts: { cta?: { label: string; url: string }; relatedType?: string; relatedId?: string; preferUserId?: string | null } = {},
) {
  let recipients: string[] = [];
  if (opts.preferUserId) {
    const u = await db.user.findFirst({ where: { id: opts.preferUserId, kind: "STAFF", isActive: true }, select: { email: true } });
    if (u) recipients = [u.email];
  }
  if (!recipients.length) {
    const staff = await db.user.findMany({ where: { kind: "STAFF", isActive: true }, select: { email: true, staffRole: true }, orderBy: { createdAt: "asc" } });
    recipients = staff.filter((s) => staffCan(s.staffRole as StaffRole, perm) && s.staffRole !== "OWNER").map((s) => s.email).slice(0, 3);
    if (!recipients.length) recipients = staff.filter((s) => s.staffRole === "OWNER").map((s) => s.email).slice(0, 1);
  }
  for (const to of recipients) await sendTemplated(to, template, subject, paragraphs, opts);
  return recipients;
}
