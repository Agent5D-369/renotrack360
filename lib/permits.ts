import type { PrismaClient, PermitStatus } from "@prisma/client";
import { findStaffRecord } from "./staff-record";

export const permitSteps: Record<PermitStatus, PermitStatus[]> = {
  NEEDS_REVIEW: ["DRAFTING", "NOT_REQUIRED"], NOT_REQUIRED: ["NEEDS_REVIEW"],
  DRAFTING: ["SUBMITTED", "NEEDS_REVIEW"], SUBMITTED: ["APPROVED", "DRAFTING"],
  APPROVED: ["INSPECTION_SCHEDULED", "NEEDS_REVIEW"],
  INSPECTION_SCHEDULED: ["PASSED", "FAILED", "APPROVED"],
  FAILED: ["INSPECTION_SCHEDULED"], PASSED: ["INSPECTION_SCHEDULED", "CLOSED"],
  CLOSED: ["NEEDS_REVIEW"]
};

export async function permitAction(db: PrismaClient, actor: string, jobId: string, input: {
  id: string; revision: string; next: string; name: string; jurisdiction: string;
  evidence: string; number: string; date: string;
}) {
  const { id, revision, name, jurisdiction, evidence, number, date } = input;
  const next = input.next as PermitStatus;
  if (evidence.trim().length < 3 || evidence.length > 500 || number.length > 100) return false;
  return db.$transaction(async tx => {
    const staff = await findStaffRecord(tx, { id: actor });
    if (!staff) return false;
    const organizationId = staff.organizationId;
    const job = await tx.job.findFirst({ where: { id: jobId, organizationId } });
    if (!job) return false;
    let entityId = id;
    let from = "";
    if (!id) {
      if (next !== "NEEDS_REVIEW" || [name, jurisdiction].some(s => s.trim().length < 2 || s.length > 150)) return false;
      const created = await tx.permitRecord.create({ data: { jobId, permitName: name, jurisdiction, notes: evidence } });
      entityId = created.id;
    } else {
      const current = await tx.permitRecord.findFirst({ where: { id, jobId } });
      if (!current || current.updatedAt.toISOString() !== revision || !permitSteps[current.status].includes(next)) return false;
      from = current.status;
      const inspection = new Date(date + "T12:00:00Z");
      if (next === "INSPECTION_SCHEDULED" && (!Number.isFinite(+inspection) || inspection.toISOString().slice(0,10) !== date)) return false;
      if (next === "APPROVED" && !number.trim() && !current.permitNumber) return false;
      const result = await tx.permitRecord.updateMany({ where: { id, jobId, status: current.status, updatedAt: current.updatedAt },
        data: { status: next, notes: evidence, permitNumber: next === "APPROVED" ? number.trim() || current.permitNumber : undefined,
          submittedAt: next === "SUBMITTED" ? new Date() : undefined,
          approvedAt: next === "APPROVED" && current.status === "SUBMITTED" ? new Date() : undefined,
          inspectionDate: next === "INSPECTION_SCHEDULED" ? inspection : next === "APPROVED" ? null : undefined } });
      if (!result.count) return false;
    }
    await tx.auditEvent.create({ data: { organizationId, actorUserId: actor, action: "PERMIT_RECORDED",
      entityType: "PermitRecord", entityId, metadata: { jobId, from, next, evidence, number, date } } });
    return true;
  });
}
