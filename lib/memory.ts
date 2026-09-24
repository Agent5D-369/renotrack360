import { Prisma, PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { z } from "zod";
import { hasStaffAccess } from "./staff-policy";
import { DEFAULT_ORG_ID } from "./constants";

/**
 * Institutional memory: what the company learned, kept where it can be checked.
 *
 * The frame's rule is enforced rather than described. Every record is one of four kinds - a **source
 * fact**, a **derived metric**, an **interpretation** or a **human-approved lesson** - and every record
 * pins the records it came from by digest. Three consequences follow, and they are the point:
 *
 * - a record whose source cannot be found is refused at capture, so nothing enters memory unsourced;
 * - a record whose source has since changed reads as **STALE** and says so, instead of quietly becoming
 *   a summary nobody can trust;
 * - a proposal is not knowledge. Only the owner approves one, and a rejection is kept as a rejection
 *   rather than deleted, because "we considered that and decided it was wrong" is also memory.
 */

export class MemoryError extends Error {}

const SOURCE_TYPES = ["JOB", "PROPERTY", "WORK_PACKAGE", "COST_OBSERVATION"] as const;
type SourceType = typeof SOURCE_TYPES[number];
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

const sourceSchema = z.object({ type: z.enum(SOURCE_TYPES), id: z.string().min(1), label: z.string().trim().min(2).max(180) });
const proposeSchema = z.object({
  kind: z.enum(["SOURCE_FACT", "DERIVED_METRIC", "INTERPRETATION", "LESSON"]),
  // What the memory is *about*, which is not the same as what it was taken *from*.
  subjectType: z.enum(["JOB", "PROPERTY", "WORK_PACKAGE", "TRADE", "VENDOR", "COST_BASIS", "COMPANY"]),
  subjectId: z.string().max(180).default(""),
  subjectLabel: z.string().trim().min(2).max(180),
  statement: z.string().trim().min(20).max(2000),
  basis: z.string().trim().min(20).max(4000),
  sources: z.array(sourceSchema).min(1).max(20),
});

/**
 * The fingerprint of one source record. Memory is pinned to this, not to a copy of the source: when the
 * underlying record moves, the memory that cited it is visibly out of date rather than silently wrong.
 */
async function fingerprint(db: PrismaClient | Prisma.TransactionClient, type: SourceType, id: string) {
  if (type === "JOB") {
    const job = await db.job.findFirst({ where: { id, organizationId: DEFAULT_ORG_ID }, select: { id: true, jobName: true, jobStatus: true, contractAmount: true, updatedAt: true } });
    return job ? { label: job.jobName, digest: hash({id: job.id, status: job.jobStatus, contract: job.contractAmount.toFixed(2), updatedAt: job.updatedAt.toISOString()}) } : null;
  }
  if (type === "PROPERTY") {
    const property = await db.property.findFirst({ where: { id, organizationId: DEFAULT_ORG_ID }, select: { id: true, propertyAddress: true, currentCondition: true, updatedAt: true } });
    return property ? { label: property.propertyAddress ?? property.id, digest: hash({id: property.id, condition: property.currentCondition, updatedAt: property.updatedAt.toISOString()}) } : null;
  }
  if (type === "WORK_PACKAGE") {
    const work = await db.workPackage.findFirst({ where: { id, scopeItem: { organizationId: DEFAULT_ORG_ID } },
      select: { id: true, scopeItem: { select: { sourceLineRef: true, amount: true } }, steps: { select: { id: true, evidence: { select: { id: true } }, reviews: { select: { id: true, outcome: true } } } } } });
    return work ? { label: work.scopeItem.sourceLineRef,
      digest: hash({id: work.id, amount: work.scopeItem.amount.toFixed(2), steps: work.steps.map(step => [step.id, step.evidence.length, step.reviews.map(review => review.outcome)])}) } : null;
  }
  const observation = await db.costObservation.findFirst({ where: { id, organizationId: DEFAULT_ORG_ID }, select: { id: true, name: true, target: true, reviewDate: true, importedAt: true } });
  return observation ? { label: observation.name, digest: hash({id: observation.id, target: observation.target?.toFixed(2) ?? null, reviewDate: observation.reviewDate, importedAt: observation.importedAt.toISOString()}) } : null;
}

/** Record a claim, with its sources verified to exist and pinned by digest. No approval happens here. */
export async function proposeMemory(db: PrismaClient, actorId: string, raw: unknown) {
  const parsed = proposeSchema.safeParse(raw);
  if (!parsed.success) throw new MemoryError("Complete the statement, its basis and at least one source record: " + parsed.error.issues[0].path.join("."));
  const input = parsed.data;
  const actor = await db.user.findUnique({ where: { id: actorId }, include: { memberships: true } });
  const member = actor?.memberships.find(value => value.organizationId === actor.organizationId);
  if (!hasStaffAccess(actor, member ?? null)) throw new MemoryError("Staff access denied.");
  const sources: Array<{type: SourceType; id: string; label: string; digest: string}> = [];
  for (const source of input.sources) {
    const found = await fingerprint(db, source.type, source.id);
    if (!found) throw new MemoryError(`The source record ${source.label} (${source.type}) does not exist in this company, so nothing can be remembered from it.`);
    sources.push({type: source.type, id: source.id, label: found.label, digest: found.digest});
  }
  return db.memoryRecord.create({ data: { organizationId: actor!.organizationId!, kind: input.kind, subjectType: input.subjectType,
    subjectId: input.subjectId || null, subjectLabel: input.subjectLabel, statement: input.statement, basis: input.basis, sources, proposedById: actorId } });
}

/** Only the owner turns a proposal into knowledge. A rejection is recorded, never deleted. */
export async function reviewMemory(db: PrismaClient, actorId: string, recordId: string, raw: unknown) {
  const parsed = z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().min(20).max(2000) }).safeParse(raw);
  if (!parsed.success) throw new MemoryError("Record a review note of at least 20 characters explaining the decision.");
  const actor = await db.user.findUnique({ where: { id: actorId }, include: { memberships: true } });
  const member = actor?.memberships.find(value => value.organizationId === actor.organizationId);
  if (!hasStaffAccess(actor, member ?? null)) throw new MemoryError("Staff access denied.");
  if (actor!.role !== "OWNER" || member!.role !== "OWNER") throw new MemoryError("The current owner reviews what the company remembers.");
  const record = await db.memoryRecord.findFirst({ where: { id: recordId, organizationId: actor!.organizationId! } });
  if (!record) throw new MemoryError("Memory record not found.");
  if (record.status !== "PROPOSED") throw new MemoryError("This record has already been reviewed. Propose a new one rather than rewriting the decision.");
  const reviewed = await db.memoryRecord.update({ where: { id: record.id }, data: { status: parsed.data.decision === "approve" ? "APPROVED" : "REJECTED",
    reviewedById: actorId, reviewedAt: new Date(), reviewNote: parsed.data.note } });
  await db.auditEvent.create({ data: { organizationId: actor!.organizationId!, actorUserId: actorId, action: parsed.data.decision === "approve" ? "MEMORY_APPROVED" : "MEMORY_REJECTED",
    entityType: "MemoryRecord", entityId: record.id, metadata: { kind: record.kind, subjectType: record.subjectType, subjectId: record.subjectId, sources: (record.sources as unknown[]).length, note: parsed.data.note } } });
  return reviewed;
}

export type MemoryView = { id: string; kind: string; status: string; subjectLabel: string; subjectType: string; subjectId: string | null;
  statement: string; basis: string; proposedAt: string; reviewNote: string | null;
  // `stale` is computed now, from the sources as they stand: memory that can no longer be verified says so.
  sources: Array<{type: string; id: string; label: string; stale: boolean}>; stale: boolean };

/**
 * Read the memory held about a subject. Approved records come first, proposals and rejections stay
 * visible beside them so a reader can see what is decided and what is not.
 */
export async function memoryFor(db: PrismaClient, options: {subjectType?: string; subjectId?: string; includeProposals?: boolean} = {}): Promise<MemoryView[]> {
  const records = await db.memoryRecord.findMany({ where: { organizationId: DEFAULT_ORG_ID,
    ...(options.subjectType ? {subjectType: options.subjectType} : {}), ...(options.subjectId ? {subjectId: options.subjectId} : {}),
    ...(options.includeProposals ? {} : {status: "APPROVED"}) }, orderBy: [{status: "asc"}, {proposedAt: "desc"}], take: 100 });
  const views: MemoryView[] = [];
  for (const record of records) {
    const pinned = record.sources as Array<{type: SourceType; id: string; label: string; digest: string}>;
    const sources: MemoryView["sources"] = [];
    for (const source of pinned) {
      const current = await fingerprint(db, source.type, source.id);
      sources.push({type: source.type, id: source.id, label: source.label, stale: !current || current.digest !== source.digest});
    }
    views.push({ id: record.id, kind: record.kind, status: record.status, subjectLabel: record.subjectLabel, subjectType: record.subjectType,
      subjectId: record.subjectId, statement: record.statement, basis: record.basis, proposedAt: record.proposedAt.toISOString(),
      reviewNote: record.reviewNote, sources, stale: sources.some(source => source.stale) });
  }
  return views;
}
