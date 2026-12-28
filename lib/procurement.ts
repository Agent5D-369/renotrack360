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
    const item = await tx.selectionItem.findFirst({ where: { id, ...scope }, include: { options: { select: { id: true, vendor: true } } } });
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
      metadata: { from: item.procurementStatus, to: next, evidence, optionId: item.selectedOptionId,
        supplier: item.options.find(o => o.id === item.selectedOptionId)?.vendor?.trim() || item.selectedVendor?.trim() || null }
    } });
    return true;
  });
}

export async function supplierHistory(db: PrismaClient, organizationId: string, today = new Date()) {
  const [quotes, records] = await Promise.all([
    db.vendorQuote.findMany({ where: { organizationId }, orderBy: [{quoteDate:"desc"},{id:"desc"}],
      select: { vendorName: true, quotedAmount: true, quoteDate: true, expiresAt: true } }),
    db.auditEvent.findMany({ where: { organizationId, entityType: "SelectionItem", action: "PROCUREMENT_RECORDED" },
      select: { entityId: true, metadata: true } })
  ]);
  const suppliers = new Map<string, { name: string; orders: Set<string>; delivered: Set<string>;
    issues: number; quotes: typeof quotes }>();
  function row(name: string) {
    const key = name.trim().replace(/\s+/g, " ").toLowerCase();
    if (!suppliers.has(key)) suppliers.set(key, { name: name.trim(), orders: new Set(), delivered: new Set(), issues: 0, quotes: [] });
    return suppliers.get(key)!;
  }
  for (const q of quotes) if (q.vendorName.trim()) row(q.vendorName).quotes.push(q);
  let unattributed = 0;
  for (const event of records) {
    const data = event.metadata as {supplier?:unknown;to?:string} | null;
    if (!data?.to || !["Ordered", "Delivered", "Receiving issue"].includes(data.to)) continue;
    if (typeof data.supplier !== "string" || !data.supplier.trim()) { unattributed++; continue; }
    const supplier = row(data.supplier);
    if (data.to === "Ordered") supplier.orders.add(event.entityId);
    if (data.to === "Delivered") supplier.delivered.add(event.entityId);
    if (data.to === "Receiving issue") supplier.issues++;
  }
  return { unattributed, rows: Array.from(suppliers.values(), s => ({
    name:s.name, orders:s.orders.size, delivered:s.delivered.size, issues:s.issues,
    quotes:s.quotes.map(q => ({...q, expiry: !q.expiresAt ? "Expiry unknown" : q.expiresAt < today ? "Expired" : "Expires"}))
  })).sort((a,b) => a.name.localeCompare(b.name)) };
}
