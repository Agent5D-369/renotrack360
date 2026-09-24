import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { financeActor, FinancialRecordError } from "./finance-lock";
import { adoptScopePackageWithin, scopeAdoptionPayload, scopeContentSchema, scopeReviewState } from "./work-package";
import { DEFAULT_ORG_ID } from "./constants";

/**
 * Carries an applied change into the work it bought.
 *
 * The change ledger moves the contract; this maps the added scope that the contract now pays for into
 * a retained scope item and its ordered work package, under the same invariants as a contract line:
 * owner review, a retained work version whose digest still verifies, the change's own pricing
 * scenario, a private accepted-scope document, and the allocation ceiling.
 *
 * It deliberately cannot invent scope. The contract line, the amount and the pricing scenario are
 * taken from the applied change, never from the form, so a mapping cannot quietly reprice a change.
 */

/** One applied change has one contract line, derived from its own id so it can never be duplicated. */
export const changeLineRef = (changeOrderId: string) => `change-${changeOrderId}`.toLowerCase();

const changeScopeInputSchema = scopeContentSchema.extend({
  requestId: z.string().uuid(),
  phaseId: z.string().min(1),
  workItemVersionId: z.string().min(1),
  acceptedScopeFileId: z.string().min(1),
  reviewedDigest: z.string().regex(/^[a-f0-9]{64}$/),
});

async function ownedChange(db: PrismaClient, changeOrderId: string) {
  const order = await db.changeOrder.findFirst({
    where: { id: changeOrderId, job: { organizationId: DEFAULT_ORG_ID } },
    include: { job: true, appliedChange: true, priceSnapshot: true },
  });
  if (!order || order.job.organizationId !== DEFAULT_ORG_ID) throw new FinancialRecordError("Change order access denied.");
  return order;
}

/** Read-only review state for the mapping form: only an applied change can be mapped, and only once. */
export async function changeScopeReview(db: PrismaClient, changeOrderId: string) {
  const order = await ownedChange(db, changeOrderId);
  const mapped = await db.scopeItem.findUnique({
    where: { jobId_sourceLineRef: { jobId: order.jobId, sourceLineRef: changeLineRef(order.id) } },
    include: { workPackage: true },
  });
  if (!order.appliedChange) return { order, appliedChange: null, mapped, ready: false, reason: "Only a client-approved, applied change can be mapped into work." };
  if (order.appliedChange.amount.lte(0)) return { order, appliedChange: order.appliedChange, mapped, ready: false, reason: "A credit change carries no added scope to map." };
  if (!order.priceSnapshotId || !order.priceSnapshot) return { order, appliedChange: order.appliedChange, mapped, ready: false, reason: "This change has no retained pricing scenario to bound its scope." };
  const state = await scopeReviewState(db, order.jobId);
  return {
    order, appliedChange: order.appliedChange, mapped, ready: true, reason: null,
    contract: state.job.contractAmount,
    allocated: state.allocated,
    digest: state.digest,
  };
}

export async function mapApprovedChangeScope(db: PrismaClient, actorId: string, changeOrderId: string, raw: unknown, root: string) {
  const parsed = changeScopeInputSchema.safeParse(raw);
  if (!parsed.success) throw new FinancialRecordError("Complete the mapped scope, responsible people, measurements and owner acknowledgment: " + parsed.error.issues[0].path.join("."));
  const input = parsed.data;
  const order = await ownedChange(db, changeOrderId);
  if (!order.appliedChange || !["APPROVED", "COMPLETED"].includes(order.status)) throw new FinancialRecordError("Only a client-approved, applied change can map its added scope into work.");
  if (order.appliedChange.amount.lte(0)) throw new FinancialRecordError("A credit change carries no added scope to map.");
  if (!order.priceSnapshotId || !order.priceSnapshot) throw new FinancialRecordError("This change has no retained pricing scenario, so its scope cannot be bounded.");

  // The contract line, the amount and the pricing scenario come from the change, never from the form.
  const payload = await scopeAdoptionPayload(db, actorId, order.jobId, {
    ...input,
    sourceLineRef: changeLineRef(order.id),
    sourceFileId: input.acceptedScopeFileId,
    priceSnapshotId: order.priceSnapshotId,
    agreedAmount: order.appliedChange.amount.toFixed(2),
    approvedScopeVerified: true,
  }, root);

  return db.$transaction(async tx => {
    const organizationId = await financeActor(tx, actorId, true);
    const current = await tx.changeOrder.findFirst({ where: { id: order.id, job: { organizationId } }, include: { appliedChange: true, priceSnapshot: true } });
    if (!current?.appliedChange || !["APPROVED", "COMPLETED"].includes(current.status)) throw new FinancialRecordError("Only a client-approved, applied change can map its added scope into work.");
    if (!current.priceSnapshot || !current.priceSnapshot.sellingPrice.eq(current.appliedChange.amount)) throw new FinancialRecordError("The change's retained pricing scenario no longer matches its applied amount. Review the change before mapping its scope.");
    // A mapping is recorded once. A retry of the same request returns the retained package without a
    // second audit row; a different request for the same change is refused by the shared adoption path.
    const existing = await tx.scopeItem.findUnique({ where: { jobId_sourceLineRef: { jobId: order.jobId, sourceLineRef: changeLineRef(order.id) } }, include: { workPackage: true } });
    const workPackage = await adoptScopePackageWithin(tx, actorId, order.jobId, payload);
    if (!existing) await tx.auditEvent.create({ data: { organizationId, actorUserId: actorId, action: "APPROVED_CHANGE_SCOPE_MAPPED", entityType: "WorkPackage", entityId: workPackage.id,
      metadata: { changeOrderId: current.id, appliedChangeId: current.appliedChange.id, scopeItemId: workPackage.scopeItemId, amount: current.appliedChange.amount.toFixed(2),
        addedDays: current.appliedChange.addedDays, pricedFromChange: true, contractChanged: false, scheduleChangedHere: false } } });
    return workPackage;
  });
}
