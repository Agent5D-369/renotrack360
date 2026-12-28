import { tradeRoster } from "./trades";
import { materialReady, purchasingHold } from "./procurement";
import { Prisma, PrismaClient } from "@prisma/client";
import { DEFAULT_ORG_ID } from "./constants";
import { orderedReviewState, packageStatusSelect, scopeContentSchema } from "./work-package";

/**
 * Construction readiness: whether a job may actually start, rather than whether somebody chose a date.
 *
 * The frame's rule is that construction should not begin merely because a date was picked, and the demo
 * story's permit chapter is the same idea. Every item below is computed from a record, and each one is
 * one of three things: **ready** because the record says so, **blocked** because a record says it is not,
 * or **not recorded** because nothing exists to judge - which is never silently treated as ready. The
 * score counts only what is proven, so an unrecorded trade lowers readiness rather than hiding in a
 * footnote.
 */

export class ReadinessError extends Error {}
export type ReadinessState = "READY" | "BLOCKED" | "NOT_RECORDED";
export type ReadinessItem = { key: string; title: string; state: ReadinessState; detail: string; sources: Array<{type: string; id: string; label: string}> };

export async function jobReadiness(db: PrismaClient, jobId: string, organizationId: string = DEFAULT_ORG_ID) {
  const job = await db.job.findFirst({
    where: { id: jobId, organizationId },
    include: {
      financialBaseline: true, approvedQuote: { include: { lineItems: true } },
      scopeItems: { orderBy: { createdAt: "asc" }, include: { workPackage: { select: { id: true, ...packageStatusSelect } } } },
      permits: true, selectionSheets: { include: { items: true } },
      invoices: { include: { payments: true } },
    },
  });
  if (!job) throw new ReadinessError("Job not found.");
  const items: ReadinessItem[] = [];
  const sources = (label: string, id: string, type = "JOB") => [{type, id, label}];

  // 1. The contract itself, and the deposit condition the client agreed to.
  const received = job.invoices.flatMap(invoice => invoice.payments).filter(payment => payment.status === "COMPLETED").reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
  items.push({ key: "contract", title: "Contract and deposit condition",
    state: !job.financialBaseline ? "NOT_RECORDED" : job.financialBaseline.requiredDeposit.lte(0) ? "NOT_RECORDED" : received.gte(job.financialBaseline.requiredDeposit) ? "READY" : "BLOCKED",
    detail: !job.financialBaseline ? "The owner has not reviewed the contract and receipts, so the deposit condition is unrecorded."
      : job.financialBaseline.requiredDeposit.lte(0) ? "No deposit condition is recorded for this job."
      : received.gte(job.financialBaseline.requiredDeposit) ? `The documented deposit of ${job.financialBaseline.requiredDeposit.toFixed(2)} has been received.`
      : `The documented deposit is ${job.financialBaseline.requiredDeposit.toFixed(2)} and ${received.toFixed(2)} has been received.`,
    sources: job.financialBaseline ? sources("Contract and deposit review", job.financialBaseline.id, "JOB_FINANCIAL_BASELINE") : [] });

  // 2. The scope being built is the scope that was agreed and mapped.
  const lines = job.approvedQuote?.lineItems ?? [];
  // The scope content is validated before it is counted, so a malformed mapping cannot pass as mapped work.
  const areaKey = (area: string) => area.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const mapped = job.scopeItems.filter(item => item.workPackage && scopeContentSchema.safeParse(item.content).success);
  const validScope = lines.flatMap(line => {
    const key = areaKey(line.scopeArea);
    const exact = mapped.find(item => item.sourceLineRef === ("line-" + line.id).toLowerCase());
    const legacy = !key.startsWith("line-") && lines.filter(l => areaKey(l.scopeArea) === key).length === 1
      ? mapped.find(item => item.sourceLineRef === key) : undefined;
    const match = exact ?? legacy;
    return match ? [match] : [];
  });
  items.push({ key: "scope", title: "Approved scope is mapped to work",
    state: !lines.length ? "NOT_RECORDED" : validScope.length === lines.length ? "READY" : "BLOCKED",
    detail: !lines.length ? "This job has no agreed contract lines to compare against."
      : validScope.length ? `${validScope.length} of ${lines.length} agreed contract lines have ordered work mapped against them.`
      : "No agreed contract line has ordered work mapped against it yet.",
    sources: validScope.map(item => ({type: "SCOPE_ITEM", id: item.id, label: item.sourceLineRef})) });

  // 3. Permits: the city's answer, not ours.
  const notApproved = job.permits.filter(permit => !["APPROVED", "NOT_REQUIRED", "PASSED", "CLOSED"].includes(String(permit.status)));
  items.push({ key: "permits", title: "Permits and inspections",
    state: !job.permits.length ? "NOT_RECORDED" : notApproved.length ? "BLOCKED" : "READY",
    detail: !job.permits.length ? "No permit requirement or record is held against this job."
      : notApproved.length ? `${notApproved.length} of ${job.permits.length} permit records are not approved: ${notApproved.map(permit => `${permit.permitName} (${String(permit.status).toLowerCase().replaceAll("_", " ")})`).join(", ")}.`
      : `All ${job.permits.length} recorded permits are approved.`,
    sources: job.permits.map(permit => ({type: "PERMIT", id: permit.id, label: permit.permitName})) });

  // 4. Selections that gate construction, judged against the job's own start date.
  const selections = job.selectionSheets.flatMap(sheet => sheet.items);
  const gating = selections.filter(item => item.requiredByDate && job.startDate && item.requiredByDate <= job.startDate);
  const undecided = gating.filter(item => !["APPROVED", "ORDERED", "RECEIVED", "INSTALLED"].includes(String(item.decisionStatus)));
  items.push({ key: "selections", title: "Selections that gate the start",
    state: !gating.length ? "NOT_RECORDED" : undecided.length ? "BLOCKED" : "READY",
    detail: !gating.length ? "No selection has a need date on or before the planned start, so none is gating it."
      : undecided.length ? `${undecided.length} of ${gating.length} selections needed by the start are not decided: ${undecided.map(item => item.itemName).join(", ")}.`
      : `All ${gating.length} selections needed by the start are decided.`,
    sources: gating.map(item => ({type: "SELECTION", id: item.id, label: item.itemName})) });

  // 5. Procurement: anything ordered-but-not-on-site that the first work needs.
  const waiting = selections.filter(item => !materialReady(item));
  items.push({ key: "procurement", title: "Materials and long-lead items",
    state: !selections.length ? "NOT_RECORDED" : waiting.length ? "BLOCKED" : "READY",
    detail: !selections.length ? "No selections or material records exist for this job."
      : waiting.length ? `${waiting.length} selected item${waiting.length === 1 ? " is" : "s are"} not yet on site or awaiting clearance: ${waiting.map(item => `${item.itemName} (${purchasingHold(item) ?? (item.procurementStatus || "unknown")})`).join(", ")}.`
      : "Every selected item is recorded as inspected, staged, installed or complete.",
    sources: selections.map(item => ({type: "SELECTION", id: item.id, label: item.itemName})) });

  // 6. The spine's own precondition: the first package's release step, which is what "site release" means.
  const packages = job.scopeItems.flatMap(item => item.workPackage ? [item.workPackage] : []);
  const firstPackage = packages[0];
  let releaseState: ReadinessState = "NOT_RECORDED", releaseDetail = "No ordered work is mapped yet, so there is nothing to release.";
  if (firstPackage) {
    const states = orderedReviewState(firstPackage.steps);
    const release = states[0];
    releaseState = release?.done ? "READY" : "BLOCKED";
    releaseDetail = release?.done ? "The first package's opening hold point has been reviewed and released."
      : "The first package's opening hold point has not been released, so the work it precedes cannot start.";
  }
  items.push({ key: "release", title: "The work has been released to start",
    state: releaseState, detail: releaseDetail,
    sources: firstPackage ? [{type: "WORK_PACKAGE", id: firstPackage.id, label: "first mapped package"}] : [] });

  const trades = await tradeRoster(db, organizationId, jobId);
  const pending = trades.filter(t => !t.confirmed);
  items.push({ key: "trades", title: "Critical trades confirmed",
    state: !trades.length || !job.startDate || !trades.some(t => t.revision) ? "NOT_RECORDED" : pending.length ? "BLOCKED" : "READY",
    detail: !trades.length ? "Map work to identify the installers." : !job.startDate ? "Set a planned start date."
      : pending.length ? "Confirm availability for " + pending.map(t => t.installerName + " (" + t.title + ")").join(", ")
      : "All mapped installers confirmed for the planned start.",
    sources: trades.map(t => ({ type: "SCOPE_ITEM", id: t.id, label: t.installerName })) });
  const ready = items.filter(item => item.state === "READY").length;
  const blocked = items.filter(item => item.state === "BLOCKED").length;
  const unrecorded = items.filter(item => item.state === "NOT_RECORDED").length;
  return { job: {id: job.id, jobName: job.jobName, startDate: job.startDate?.toISOString().slice(0, 10) ?? null},
    score: {ready, blocked, unrecorded, total: items.length, percentReady: Math.round((ready / items.length) * 100)},
    trades, permits: job.permits, canStart: blocked === 0 && unrecorded === 0, items,
    blockers: items.filter(item => item.state !== "READY").map(item => `${item.title}: ${item.detail}`) };
}
