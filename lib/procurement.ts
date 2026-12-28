import type { PrismaClient, SelectionItem } from "@prisma/client";
import { findStaffRecord } from "./staff-record";

const steps = ["Not ordered", "Price verified", "Ordered", "Vendor confirmed", "In transit",
  "Delivered", "Inspected", "Staged", "Installed", "Complete"];
const hold = "Receiving issue";

type Material = Pick<SelectionItem, "decisionStatus" | "changeOrderNeeded" | "procurementStatus">;

export function purchasingHold(item: Material) {
  if (item.changeOrderNeeded) return "Resolve the change order first";
  if (!["APPROVED", "ORDERED", "RECEIVED", "INSTALLED"].includes(item.decisionStatus)) return "Awaiting approval";
  return null;
}

function stage(item: Material) {
  return steps.findIndex(step => step.toLowerCase() === item.procurementStatus.trim().toLowerCase());
}

export function materialReady(item: Material) {
  return !purchasingHold(item) && stage(item) >= steps.indexOf("Inspected");
}

export function nextMilestones(item: Material) {
  if (purchasingHold(item)) return [];
  if (item.procurementStatus === hold) return ["Delivered"];
  const index = stage(item);
  if (index < 0 || index === steps.length - 1) return [];
  return ["In transit", "Delivered", "Inspected", "Staged"].includes(steps[index])
    ? [steps[index + 1], hold] : [steps[index + 1]];
}

export async function recordMilestone(db: PrismaClient, actor: string, id: string,
  revision: string, next: string, reference: string) {
  const evidence = reference.trim();
  if (evidence.length < 3 || evidence.length > 500) return false;
  return db.$transaction(async tx => {
    const staff = await findStaffRecord(tx, { id: actor });
    if (!staff) return false;
    const scope = { selectionSheet: { job: { organizationId: staff.organizationId } } };
    const item = await tx.selectionItem.findFirst({ where: { id, ...scope } });
    if (!item || revision !== item.updatedAt.toISOString() || !nextMilestones(item).includes(next)) return false;
    const result = await tx.selectionItem.updateMany({
      where: { id, ...scope, updatedAt: item.updatedAt, procurementStatus: item.procurementStatus,
        decisionStatus: item.decisionStatus, changeOrderNeeded: false },
      data: { procurementStatus: next }
    });
    if (!result.count) return false;
    await tx.auditEvent.create({ data: {
      organizationId: staff.organizationId, actorUserId: actor, action: "PROCUREMENT_RECORDED",
      entityType: "SelectionItem", entityId: id,
      metadata: { from: item.procurementStatus, to: next, evidence, optionId: item.selectedOptionId }
    } });
    return true;
  });
}
