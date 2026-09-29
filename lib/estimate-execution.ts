import { Prisma, PrismaClient } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { financeActor, FinancialRecordError } from "./finance-lock";
import { adoptScopePackageWithin, scopeAdoptionPayload, scopeReviewState, type ScopeAdoptionPayload } from "./work-package";
import { workItemSchema, type WorkItemContent } from "./work-item-pilot";
import { DEFAULT_ORG_ID } from "./constants";

/**
 * An accepted estimate should become ordered work without a person rebuilding it line by line.
 *
 * The whole design is in what this refuses to do. It adopts a contract line only when the company holds
 * a work definition that actually matches that line, a retained pricing scenario that equals the price
 * the client agreed, and a retained accepted-scope document belonging to the job. Everything else is
 * **reported, not invented** - a line with no matching work definition is the most useful thing the plan
 * can tell Flipside, because it is a gap in the library rather than in the estimate.
 */

export class EstimateExecutionError extends Error {}

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const STOP = new Set(["and", "the", "with", "both", "new", "full", "all", "from", "for", "per", "job", "work", "areas", "area", "existing", "client"]);
const tokens = (text: string) => text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(word => word.length >= 4 && !STOP.has(word));
const scopeLineRef = (scopeArea: string) => scopeArea.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/**
 * How recognisable a work definition's own name is inside an estimate line.
 *
 * Two shared meaningful words is the threshold a line has to clear before the plan will adopt it. This
 * is exported so the library can be measured against a real estimate's lines rather than assumed to
 * fit them: a definition named in the company's own estimating vocabulary matches, and a definition
 * named after the trade in general does not - which is the honest way round.
 */
export function definitionCoverScore(definitionName: string, lineText: string): number {
  const lineTokens = new Set(tokens(lineText));
  const nameTokens = new Set(tokens(definitionName));
  let score = 0;
  for (const token of nameTokens) if (lineTokens.has(token)) score += 1;
  return score;
}

export type EstimateLinePlan = {
  lineId: string; scopeArea: string; lineItemName: string; amount: string;
  state: "READY" | "ALREADY_MAPPED" | "NO_WORK_DEFINITION" | "AMBIGUOUS_MATCH" | "NO_PRICING_SCENARIO" | "NO_ACCEPTED_SCOPE_DOCUMENT";
  reason: string;
  workItemVersionId: string | null; workItemName: string | null; priceSnapshotId: string | null;
  phaseId: string | null; phase: string | null;
};

/** Which phase of this job a line belongs to, by the job's own phase names rather than a fixed table. */
function phaseFor(line: {scopeArea: string; lineItemName: string}, phases: Array<{id: string; phaseNumber: number; phaseName: string}>) {
  const text = `${line.scopeArea} ${line.lineItemName}`.toLowerCase();
  const named = (pattern: RegExp) => phases.find(phase => pattern.test(phase.phaseName.toLowerCase()));
  if (/closeout|punch|walkthrough|handover/.test(text)) return named(/closeout|punch|handover/) ?? phases[phases.length - 1] ?? null;
  if (/demolition|preparation|demo\b/.test(text)) return named(/demolition|preparation|site prep/) ?? phases[0] ?? null;
  if (/electrical|plumbing|mechanical|rough|inspection|permit/.test(text)) return named(/rough|inspection/) ?? named(/demo|preparation/) ?? phases[0] ?? null;
  return named(/finish|cabinet|counter|tile|paint|floor/) ?? phases[Math.max(0, phases.length - 2)] ?? phases[0] ?? null;
}

/**
 * The plan: what the accepted estimate would become, and what stands in the way of each line.
 */
export async function estimateExecutionPlan(db: PrismaClient, jobId: string) {
  const job = await db.job.findFirstOrThrow({
    where: { id: jobId, organizationId: DEFAULT_ORG_ID },
    include: { approvedQuote: { include: { lineItems: { orderBy: { id: "asc" } } } }, phases: { orderBy: { phaseNumber: "asc" } },
      scopeItems: { select: { sourceLineRef: true } }, estimateConversion: { include: { acceptance: { include: { snapshot: { include: { sourceFile: true } } } } } } },
  });
  const [versions, prices, files] = await Promise.all([
    db.workItemVersion.findMany({ where: { organizationId: DEFAULT_ORG_ID }, orderBy: { createdAt: "desc" } }),
    db.priceSnapshot.findMany({ where: { organizationId: DEFAULT_ORG_ID } }),
    db.fileAsset.findMany({ where: { organizationId: DEFAULT_ORG_ID, entityType: "JOB", entityId: jobId, mimeType: "application/pdf", storageProvider: "private-volume" }, orderBy: { createdAt: "desc" } }),
  ]);
  // The accepted-scope document: the converted proposal's own file when the job has one, otherwise the
  // most recently retained job PDF. A line is not adoptable without one belonging to its own job.
  const acceptedDocument = job.estimateConversion?.acceptance.snapshot.sourceFile ?? files[0] ?? null;
  const mappedRefs = new Set(job.scopeItems.map(item => item.sourceLineRef));
  const templates = versions.map(version => ({ version, content: workItemSchema.parse(version.content) as WorkItemContent }));

  const lines: EstimateLinePlan[] = (job.approvedQuote?.lineItems ?? []).map(line => {
    const amount = new Prisma.Decimal(line.totalTarget ?? 0);
    const base = { lineId: line.id, scopeArea: line.scopeArea, lineItemName: line.lineItemName, amount: amount.toFixed(2) };
    const phase = phaseFor(line, job.phases);
    const reasons: string[] = [];
    // The rule is deliberately narrow: a work definition covers a line only when the definition's own
    // **name** is recognisable in the line, at least twice. Matching on trade or category vocabulary was
    // tried first and it happily mapped "Structural and framing" onto the wet-subfloor repair, because
    // both say "structural" and "framing" - which is exactly the kind of confident wrong answer this
    // whole function exists to avoid. A tie between two definitions is reported, never guessed.
    const lineText = `${line.scopeArea} ${line.lineItemName} ${line.clientFacingDescription ?? ""}`;
    const scored = templates
      .map(template => ({ template, score: definitionCoverScore(template.content.name, lineText) }))
      .sort((left, right) => right.score - left.score);
    const best = scored[0], second = scored[1];
    const price = prices.find(snapshot => snapshot.sellingPrice.eq(amount));

    if (mappedRefs.has(scopeLineRef(line.scopeArea)) || mappedRefs.has(`line-${line.id}`)) {
      return {...base, state: "ALREADY_MAPPED" as const, reason: "This contract line already has ordered work.", workItemVersionId: null, workItemName: null, priceSnapshotId: null,
        phaseId: phase?.id ?? null, phase: phase ? `${phase.phaseNumber}. ${phase.phaseName}` : null};
    }
    if (!acceptedDocument) reasons.push("no accepted-scope document belongs to this job");
    if (!price) reasons.push(`no retained pricing scenario equals the agreed ${amount.toFixed(2)}`);
    if (!best || best.score < 2) reasons.push("no adopted work definition matches this line");
    else if (second && second.score === best.score) reasons.push("more than one adopted work definition matches this line equally");
    if (!phase) reasons.push("the job has no phase to put this work in");

    // The gaps are reported in order of how fundamental they are: the work library first, because a line
    // with no adopted definition is a gap in the company rather than in the estimate, then the pricing.
    const matched = best && best.score >= 2 ? best : null;
    const tied = matched && second && second.score === matched.score ? second : null;
    const state = !acceptedDocument ? "NO_ACCEPTED_SCOPE_DOCUMENT" as const
      : tied ? "AMBIGUOUS_MATCH" as const
      : !matched || !phase ? "NO_WORK_DEFINITION" as const
      : !price ? "NO_PRICING_SCENARIO" as const
      : "READY" as const;
    return {...base, state,
      reason: state === "READY" ? `Matches the adopted work definition "${best!.template.content.name}" and the retained pricing scenario, in ${phase!.phaseNumber}. ${phase!.phaseName}.` : reasons.join("; "),
      workItemVersionId: state === "READY" ? best!.template.version.id : null, workItemName: state === "READY" ? best!.template.content.name : null,
      priceSnapshotId: state === "READY" ? price!.id : null,
      phaseId: phase?.id ?? null, phase: phase ? `${phase.phaseNumber}. ${phase.phaseName}` : null};
  });

  const ready = lines.filter(line => line.state === "READY");
  const plan = { job: {id: job.id, jobName: job.jobName}, document: acceptedDocument ? {id: acceptedDocument.id, fileName: acceptedDocument.fileName} : null,
    lines, readyCount: ready.length, blockedCount: lines.length - ready.length - lines.filter(line => line.state === "ALREADY_MAPPED").length, mappedCount: lines.filter(line => line.state === "ALREADY_MAPPED").length };
  return {...plan, digest: hash({jobId, documentId: acceptedDocument?.id ?? null, lines: lines.map(line => [line.lineId, line.state, line.workItemVersionId, line.priceSnapshotId, line.phaseId])})};
}

export type EstimateExecutionPlan = Awaited<ReturnType<typeof estimateExecutionPlan>>;

const adoptSchema = z.object({
  requestId: z.string().uuid(),
  reviewedDigest: z.string().regex(/^[a-f0-9]{64}$/),
  installerName: z.string().trim().min(2).max(120),
  installerQualifications: z.string().trim().min(20).max(5000),
  authorityRequirements: z.string().trim().min(20).max(5000),
  ownerReviewed: z.literal(true),
});

/**
 * Adopt every line the plan can defend, in one reviewed transaction, through the same path a hand-mapped
 * line uses. Lines the plan could not defend are left alone and reported - the caller gets the plan back
 * with what was adopted, never a half-invented work package.
 */
export async function adoptAcceptedEstimate(db: PrismaClient, actorId: string, jobId: string, raw: unknown, root: string) {
  const parsed = adoptSchema.safeParse(raw);
  if (!parsed.success) throw new FinancialRecordError("Complete the responsible installer, its recorded competence, the applicable authority requirements and the owner review before adopting an estimate.");
  const input = parsed.data;
  const plan = await estimateExecutionPlan(db, jobId);
  if (plan.digest !== input.reviewedDigest) throw new FinancialRecordError("The estimate, the work library or the pricing changed. Reload and review the plan again.");
  const adoptable = plan.lines.filter(line => line.state === "READY");
  if (!adoptable.length) throw new FinancialRecordError("No line of this estimate can be adopted yet. Resolve the reported gaps first.");
  if (!plan.document) throw new FinancialRecordError("This job has no retained accepted-scope document to map against.");

  const payloads: ScopeAdoptionPayload[] = [];
  for (const line of adoptable) {
    const version = await db.workItemVersion.findFirstOrThrow({ where: { id: line.workItemVersionId!, organizationId: DEFAULT_ORG_ID } });
    const template = workItemSchema.parse(version.content) as WorkItemContent;
    payloads.push(await scopeAdoptionPayload(db, actorId, jobId, {
      requestId: randomUUID(), phaseId: line.phaseId!, sourceLineRef: `line-${line.lineId}`, sourceFileId: plan.document.id,
      workItemVersionId: version.id, priceSnapshotId: line.priceSnapshotId!, reviewedDigest: (await scopeReviewState(db, jobId)).digest,
      agreedAmount: line.amount, approvedScopeVerified: true,
      title: line.lineItemName, area: line.scopeArea, quantity: "1", unit: template.identity.unit,
      inclusions: template.scope.join(" "), exclusions: template.exclusions.join(" "),
      measurementNotes: `${line.scopeArea} - ${line.lineItemName} at the agreed ${line.amount}, adopted from the accepted estimate for this job. Site measurement and the template's exclusions are reviewed per job.`,
      installerName: input.installerName, installerQualifications: input.installerQualifications, authorityRequirements: input.authorityRequirements,
    }, root));
  }

  return db.$transaction(async tx => {
    const organizationId = await financeActor(tx, actorId, true);
    const adopted: string[] = [];
    for (const payload of payloads) {
      const existing = await tx.scopeItem.findUnique({ where: { jobId_sourceLineRef: { jobId, sourceLineRef: payload.input.sourceLineRef } } });
      if (existing) continue;   // already adopted by an earlier run: the plan's mapping guard, re-checked inside
      // Each adoption moves the allocation, so the reviewed digest is refreshed inside the transaction: a
      // batch cannot quote a digest taken before its own first line was mapped.
      const refreshed = {...payload, input: {...payload.input, reviewedDigest: (await scopeReviewState(tx, jobId)).digest}};
      const workPackage = await adoptScopePackageWithin(tx, actorId, jobId, refreshed);
      adopted.push(workPackage.id);
    }
    await tx.auditEvent.create({ data: { organizationId, actorUserId: actorId, action: "ACCEPTED_ESTIMATE_ADOPTED", entityType: "Job", entityId: jobId,
      metadata: { adoptedPackages: adopted.length, readyLines: adoptable.length, reportedGaps: plan.lines.length - adoptable.length - plan.mappedCount,
        documentId: plan.document!.id, installerName: input.installerName, planDigest: plan.digest, contractChanged: false } } });
    return { adoptedPackageIds: adopted, plan };
  }, { timeout: 30000 });
}
