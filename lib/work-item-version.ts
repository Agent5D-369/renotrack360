import { PrismaClient } from "@prisma/client";
import { hasStaffAccess } from "./staff-policy";
import { showerPilot, workItemDigest, type WorkItemContent } from "./work-item-pilot";

export class WorkItemError extends Error {}
/** Adopt one authored planning template as this company's next immutable version of that template. */
export async function adoptWorkItem(db: PrismaClient, actorId: string, content: WorkItemContent, reviewedDigest: string) {
  const digest = workItemDigest(content);
  if (reviewedDigest !== digest) throw new WorkItemError("The template changed. Reload and review the current version.");
  return db.$transaction(async tx => {
    const user = await tx.user.findUnique({ where: { id: actorId }, include: { memberships: true } });
    const member = user?.memberships.find(value => value.organizationId === user.organizationId);
    if (!hasStaffAccess(user, member ?? null)) throw new WorkItemError("Staff access denied.");
    const organizationId = user!.organizationId!;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId + ":work-item:" + content.templateCode}, 0))::text`;
    const existing = await tx.workItemVersion.findUnique({ where: { organizationId_templateCode_contentDigest: { organizationId, templateCode: content.templateCode, contentDigest: digest } } });
    if (existing) return existing;
    const previous = await tx.workItemVersion.findFirst({ where: { organizationId, templateCode: content.templateCode }, orderBy: { revision: "desc" } });
    const version = await tx.workItemVersion.create({ data: { organizationId, templateCode: content.templateCode,
      revision: (previous?.revision ?? 0) + 1, name: content.name, contentDigest: digest, content, adoptedById: actorId } });
    await tx.auditEvent.create({ data: { organizationId, actorUserId: actorId, action: "WORK_ITEM_ADOPTED", entityType: "WorkItemVersion", entityId: version.id,
      metadata: { contentDigest: digest, edition: content.edition, manufacturerEdition: content.source.edition, purpose: "INTERNAL_PLANNING" } } });
    return version;
  });
}

export async function adoptShowerPilot(db: PrismaClient, actorId: string, reviewedDigest: string) {
  return adoptWorkItem(db, actorId, showerPilot, reviewedDigest);
}
