import type { Prisma } from "@prisma/client";
import { hasFieldAccess, hasStaffAccess } from "./staff-policy";

export class FinancialRecordError extends Error {}
export async function lockOrganizationFinance(tx: Prisma.TransactionClient, organizationId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId + ":invoice-ledger"}, 0))::text`;
}
export async function financeActor(tx: Prisma.TransactionClient, actorId: string, ownerOnly = false) {
  const user = await tx.user.findUnique({ where: { id: actorId }, include: { memberships: true } });
  const member = user?.memberships.find(value => value.organizationId === user.organizationId);
  if (!hasStaffAccess(user, member ?? null)) throw new FinancialRecordError("Staff access denied.");
  if (ownerOnly && (user!.role !== "OWNER" || member!.role !== "OWNER")) throw new FinancialRecordError("The current owner must review this financial baseline.");
  const organizationId = user!.organizationId!;
  await lockOrganizationFinance(tx, organizationId);
  return organizationId;
}

/**
 * The gate for the work record rather than for money.
 *
 * A crew membership may record evidence, a note or a problem against the ordered work; releasing work -
 * accepting evidence, marking a branch not applicable - stays with the recorded QC authority, which in
 * this company is the owner. Everything financial still goes through `financeActor` above, unchanged.
 */
export async function workActor(tx: Prisma.TransactionClient, actorId: string, options: {releaseWork?: boolean} = {}) {
  const user = await tx.user.findUnique({ where: { id: actorId }, include: { memberships: true } });
  const member = user?.memberships.find(value => value.organizationId === user.organizationId);
  if (!hasFieldAccess(user, member ?? null)) throw new FinancialRecordError("Field access denied.");
  const organizationId = user!.organizationId!;
  // Releasing stays exactly where it was before the field role existed: the current owner, not any
  // management membership. The recorded QC authority in this company is Rick's, by name.
  if (options.releaseWork && (user!.role !== "OWNER" || member!.role !== "OWNER")) throw new FinancialRecordError("Releasing work needs the recorded QC reviewer, which is the current owner.");
  await lockOrganizationFinance(tx, organizationId);
  return organizationId;
}
