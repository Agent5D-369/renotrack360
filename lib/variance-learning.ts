import { Prisma, PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { z } from "zod";
import { hasStaffAccess } from "./staff-policy";
import { saveCostObservation } from "./cost-observation";

/**
 * Cost learning: compare what Flipside estimated against what the company actually paid, across
 * comparable completed jobs, and state the result as a source-backed recommendation.
 *
 * Two rules are structural, not stylistic. First, a recommendation is only produced from jobs that
 * are actually complete and whose estimate basis exists, and it always names them - the arithmetic
 * has to be reproducible by hand from the cited jobs. Second, nothing is applied: the output is a
 * retained expected-cost observation that a person reviews, and the audit row records that no price
 * was changed. The frame's cost-intelligence section asks for exactly this and no more.
 */

export class VarianceLearningError extends Error {}

/** The frame's example uses eight comparable jobs; below that a "trend" is a coincidence. */
export const MIN_COMPARABLE_JOBS = 8;
/** Below this a variance is noise, and a recommendation would be churn. */
export const VARIANCE_REVIEW_THRESHOLD_PERCENT = 3;
/** Only these cost types can honestly re-baseline an expected cost from variance alone. */
export const COMPONENT_BY_COST_TYPE: Readonly<Record<string, "LABOR" | "MATERIAL" | "EQUIPMENT">> = {
  LABOR: "LABOR", MATERIAL: "MATERIAL", EQUIPMENT: "EQUIPMENT",
};

type Amount = Prisma.Decimal | string | number;
const decimal = (value: Amount) => new Prisma.Decimal(value);
const percent = (value: Prisma.Decimal) => value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export type VarianceRow = { jobId: string; jobName: string; estimated: Amount | null; actual: Amount };

/**
 * The hand-checkable core: totals in cents, and a variance percentage computed from those totals
 * rather than by averaging percentages, so the figure can be reproduced from the source jobs.
 */
export function summarizeVariance(rows: VarianceRow[]) {
  const usable = rows.filter(row => row.estimated !== null && row.estimated !== undefined && decimal(row.estimated).gt(0));
  const estimatedTotal = usable.reduce((sum, row) => sum.plus(decimal(row.estimated!)), new Prisma.Decimal(0));
  const actualTotal = usable.reduce((sum, row) => sum.plus(decimal(row.actual)), new Prisma.Decimal(0));
  if (estimatedTotal.lte(0)) throw new VarianceLearningError("A comparable set needs at least one job with a positive estimate to compare against.");
  const varianceAmount = actualTotal.minus(estimatedTotal);
  return {
    jobCount: new Set(usable.map(row => row.jobId)).size,
    rowCount: usable.length,
    estimatedTotal, actualTotal, varianceAmount,
    variancePercent: percent(varianceAmount.div(estimatedTotal).mul(100)),
  };
}

/** Per-job variance in the set, which is where the band in the recommendation comes from. */
function perJobVariance(rows: VarianceRow[]) {
  const byJob = new Map<string, VarianceRow[]>();
  for (const row of rows) byJob.set(row.jobId, [...(byJob.get(row.jobId) ?? []), row]);
  return [...byJob.values()].map(jobRows => summarizeVariance(jobRows).variancePercent);
}

const money = (value: Prisma.Decimal) => `$${value.toFixed(2)}`;
const signed = (value: Prisma.Decimal) => (value.gte(0) ? `${value.toFixed(2)}% over` : `${value.abs().toFixed(2)}% under`);

export async function varianceLearning(db: PrismaClient, organizationId: string, options: { key?: string; includeRetained?: boolean } = {}) {
  const costs = await db.actualCost.findMany({
    where: { organizationId, estimatedAmount: { not: null }, job: { jobStatus: "COMPLETE" } },
    select: { jobId: true, costType: true, estimatedAmount: true, actualAmount: true, job: { select: { jobName: true } }, quoteLineItem: { select: { scopeArea: true } } },
    orderBy: { costDate: "asc" },
  });
  const groups = new Map<string, { category: string; costType: string; rows: VarianceRow[] }>();
  for (const cost of costs) {
    const category = (cost.quoteLineItem?.scopeArea ?? "").trim() || cost.costType;
    const key = `${category} · ${cost.costType}`;
    const group = groups.get(key) ?? { category, costType: cost.costType, rows: [] };
    group.rows.push({ jobId: cost.jobId!, jobName: cost.job?.jobName ?? "Unnamed job", estimated: cost.estimatedAmount, actual: cost.actualAmount });
    groups.set(key, group);
  }
  const market = await db.marketCostFactor.findFirst({ where: { organizationId, active: true }, orderBy: { updatedAt: "desc" } });
  const marketAgeDays = market ? Math.floor((Date.now() - market.updatedAt.getTime()) / 86_400_000) : null;

  const candidates = [...groups.entries()].flatMap(([key, group]) => {
    const summary = summarizeVariance(group.rows);
    const component = COMPONENT_BY_COST_TYPE[group.costType];
    if (summary.jobCount < MIN_COMPARABLE_JOBS) return [];
    if (!component) return [];   // a permit or an overhead is not re-baselined from unit variance alone
    if (summary.variancePercent.abs().lt(VARIANCE_REVIEW_THRESHOLD_PERCENT)) return [];
    const spreads = perJobVariance(group.rows);
    const jobs = [...new Map(group.rows.map(row => [row.jobId, row.jobName])).entries()].map(([id, name]) => ({ id, name }));
    const label = `${group.category} ${group.costType === "LABOR" ? "labour" : group.costType.toLowerCase()}`;
    return [{
      key, category: group.category, costType: group.costType, component,
      jobCount: summary.jobCount, jobs,
      estimatedTotal: summary.estimatedTotal, actualTotal: summary.actualTotal, varianceAmount: summary.varianceAmount, variancePercent: summary.variancePercent,
      band: {low: percent(new Prisma.Decimal(100).plus(Prisma.Decimal.min(...spreads))), target: percent(new Prisma.Decimal(100).plus(summary.variancePercent)), high: percent(new Prisma.Decimal(100).plus(Prisma.Decimal.max(...spreads)))},
      statement: `${label.charAt(0).toUpperCase()}${label.slice(1)} ran ${signed(summary.variancePercent)} estimate across the last ${summary.jobCount} comparable completed jobs: ${money(summary.estimatedTotal)} estimated against ${money(summary.actualTotal)} actual.`,
      suggestion: `Consider recalibrating the expected ${group.costType === "LABOR" ? "labour" : group.costType.toLowerCase()} cost for ${group.category} before the next estimate.`,
      marketIndex: market ? {marketName: market.marketName, updatedAt: market.updatedAt.toISOString(), ageDays: marketAgeDays, note: marketAgeDays !== null && marketAgeDays > 90 ? `The ${market.marketName} market index was last updated ${marketAgeDays} days ago.` : null} : null,
      evidence: group.rows.map(row => ({jobId: row.jobId, jobName: row.jobName, estimated: decimal(row.estimated!).toFixed(2), actual: decimal(row.actual).toFixed(2)})),
    }];
  });
  // A comparison the owner has already reviewed and retained at this figure stays out of the queue;
  // it returns if the measured target moves, because then it is a new comparison, not the same one.
  let offered = candidates;
  if (!options.includeRetained) {
    const retained = await db.costObservation.findMany({ where: { organizationId, layer: "EXPECTED_DIRECT_COST" }, select: { component: true, target: true, content: true } });
    const seen = new Set(retained.flatMap(row => {
      const content = row.content as { tradeOrClass?: string; sourceKind?: string } | null;
      if (content?.sourceKind !== "FLIPSIDE_RECOMMENDATION" || !content.tradeOrClass || row.target === null) return [];
      return [`${content.tradeOrClass}|${row.component}|${row.target.toFixed(2)}`];
    }));
    offered = candidates.filter(candidate => !seen.has(`${candidate.category}|${candidate.component}|${candidate.band.target.toFixed(2)}`));
  }
  return options.key ? offered.filter(candidate => candidate.key === options.key) : offered;
}

export type VarianceCandidate = Awaited<ReturnType<typeof varianceLearning>>[number];

/**
 * Record the recommendation for human review, as a retained expected-cost observation. This is a
 * record of a recommendation, not a price change: the observation carries its own arithmetic and its
 * source jobs, and the underlying pricing scenarios are never touched.
 */
export async function recordVarianceObservation(db: PrismaClient, actorId: string, requestId: string, raw: unknown) {
  const input = z.object({ key: z.string().min(1), reviewReason: z.string().trim().min(20).max(2000) }).safeParse(raw);
  if (!input.success) throw new VarianceLearningError("Select the observation and record a specific review reason of at least 20 characters.");
  const actor = await db.user.findUnique({ where: { id: actorId }, include: { memberships: true } });
  const member = actor?.memberships.find(value => value.organizationId === actor.organizationId);
  if (!hasStaffAccess(actor, member ?? null)) throw new VarianceLearningError("Staff access denied.");
  if (actor!.role !== "OWNER" || member!.role !== "OWNER") throw new VarianceLearningError("The current owner must review a cost-learning recommendation before it is retained.");
  const organizationId = actor!.organizationId!;
  const [candidate] = await varianceLearning(db, organizationId, {key: input.data.key, includeRetained: true});
  if (!candidate) throw new VarianceLearningError("That observation is no longer supported by the completed jobs. Reload the page.");

  const cited = candidate.jobs.slice(-12);
  const sourceJobs = cited.map(job => `${job.name} (${job.id})`).join("; ") + (candidate.jobs.length > cited.length ? `; and ${candidate.jobs.length - cited.length} earlier jobs` : "");
  const today = new Date().toISOString().slice(0, 10);
  const reviewDate = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  return saveCostObservation(db, actorId, requestId, {
    name: `${candidate.category} ${candidate.costType === "LABOR" ? "labour" : candidate.costType.toLowerCase()} - learned from ${candidate.jobCount} completed jobs`,
    layer: "EXPECTED_DIRECT_COST", component: candidate.component, measure: "RATE",
    tradeOrClass: candidate.category, geography: candidate.marketIndex?.marketName ?? "Austin, TX",
    unit: "percent of estimated direct cost (100 = the estimate held)",
    low: candidate.band.low.toFixed(2), target: candidate.band.target.toFixed(2), high: candidate.band.high.toFixed(2),
    effectiveDate: today, reviewDate, basePeriod: "",
    sourceName: "Flipside Renovations - recorded job costs", sourceUrl: "https://www.renotrack360.com/",
    sourceVersion: `variance-learning-${today}`, sourceKind: "FLIPSIDE_RECOMMENDATION",
    scope: candidate.statement,
    modificationNotes: `${candidate.suggestion} Nothing is repriced automatically; apply it deliberately in a new pricing scenario.`,
    calibrationDate: today,
    calibrationBasis: `${candidate.jobCount} completed jobs: ${money(candidate.estimatedTotal)} estimated against ${money(candidate.actualTotal)} actual (${signed(candidate.variancePercent)} estimate). Source jobs: ${sourceJobs}. Reviewed because: ${input.data.reviewReason}`,
  });
}

/** Stable identifier for one candidate, so a page can post back exactly what it displayed. */
export const varianceCandidateDigest = (candidate: VarianceCandidate) =>
  createHash("sha256").update(JSON.stringify({key: candidate.key, jobs: candidate.evidence, variancePercent: candidate.variancePercent.toFixed(2)})).digest("hex");
