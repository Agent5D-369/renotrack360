import { PrismaClient } from "@prisma/client";
import { orderedReviewState, stepDefinition } from "./work-package";
import { DEFAULT_ORG_ID } from "./constants";
import { memoryFor } from "./memory";
import { varianceLearning } from "./variance-learning";
import { jobReadiness } from "./readiness";
import { selectionRisk } from "./selections";

/**
 * Scout's retrieval half: answers read from the company's own records, with the records named.
 *
 * This is deliberately not the model. The frame's rule is that Scout reasons over structured data and
 * Company Memory, and that it may retrieve, summarise, analyse and flag while never changing a contract
 * price, a scope or a promise. The strongest way to keep that promise is structural: **nothing here
 * writes, and there is a fixed set of questions rather than free-form access.** Every answer names the
 * records it came from, and says so plainly when the records hold no answer instead of improvising one.
 * The drafting and reasoning half comes later, over this, once a provider key exists.
 */

export const SCOUT_QUESTIONS = ["blocked-work", "work-about-to-be-covered", "ready-to-start", "selections-at-risk", "property-memory", "cost-overruns", "decisions-waiting", "job-status"] as const;
export type ScoutQuestion = typeof SCOUT_QUESTIONS[number];

export type ScoutAnswer = {
  question: ScoutQuestion; title: string; state: "ANSWERED" | "NOTHING_RECORDED" | "NEEDS_A_SUBJECT";
  answer: string; points: string[]; sources: Array<{type: string; id: string; label: string}>;
};

const label = (points: number, one: string, many: string) => `${points} ${points === 1 ? one : many}`;

export async function scoutAnswer(db: PrismaClient, question: ScoutQuestion, subject: {jobId?: string; propertyId?: string} = {}): Promise<ScoutAnswer> {
  if (question === "blocked-work") {
    const jobs = await db.job.findMany({ where: { organizationId: DEFAULT_ORG_ID, jobStatus: { notIn: ["COMPLETE", "WARRANTY_FOLLOW_UP"] } },
      // The reviews are ordered newest first because a step's latest review is what decides its state: an
      // unordered read handed the *oldest* review back and reported a step as stopped after it had been
      // reopened and accepted. Order is part of the meaning here, so it is stated rather than left to chance.
      select: { id: true, jobName: true, phases: { select: { workPackages: { select: { id: true, scopeItem: { select: { sourceLineRef: true } }, steps: { orderBy: { position: "asc" }, select: { id: true, position: true, templateKey: true, definition: true, evidence: { orderBy: { id: "asc" }, select: { id: true, inputDigest: true } }, reviews: { orderBy: { sequence: "desc" }, select: { id: true, outcome: true, reason: true, evidenceDigest: true, prerequisiteDigest: true } } } } } } } } } });
    const points: string[] = [], sources: ScoutAnswer["sources"] = [];
    for (const job of jobs) for (const phase of job.phases) for (const work of phase.workPackages) {
      const states = orderedReviewState(work.steps);
      work.steps.forEach((step, index) => {
        if (states[index].state !== "BLOCKED") return;
        const definition = stepDefinition(step.definition);
        points.push(`${job.jobName} · ${work.scopeItem.sourceLineRef}: step ${step.position + 1} "${definition.title}" is stopped, reported by ${step.reviews[0]?.reason?.slice(0, 160) ?? "a recorded problem"}`);
        sources.push({type: "WORK_PACKAGE", id: work.id, label: `${job.jobName} · ${work.scopeItem.sourceLineRef}`});
      });
    }
    return { question, title: "What work is stopped?", state: points.length ? "ANSWERED" : "NOTHING_RECORDED",
      answer: points.length ? `${label(points.length, "step is", "steps are")} stopped on a reported problem.` : "No step on an active job is currently stopped on a reported problem.",
      points, sources };
  }

  if (question === "work-about-to-be-covered") {
    const work = await db.workPackage.findMany({ where: { scopeItem: { organizationId: DEFAULT_ORG_ID, jobId: subject.jobId ? subject.jobId : undefined, job: { jobStatus: { notIn: ["COMPLETE", "WARRANTY_FOLLOW_UP"] } } } },
      select: { id: true, scopeItem: { select: { sourceLineRef: true, job: { select: { id: true, jobName: true } } } }, steps: { orderBy: { position: "asc" }, select: { id: true, position: true, templateKey: true, definition: true, evidence: { orderBy: { id: "asc" }, select: { id: true, requirementKey: true, inputDigest: true } }, reviews: { orderBy: { sequence: "desc" }, select: { id: true, outcome: true, evidenceDigest: true, prerequisiteDigest: true } } } } } });
    const points: string[] = [], sources: ScoutAnswer["sources"] = [];
    for (const item of work) {
      const states = orderedReviewState(item.steps);
      item.steps.forEach((step, index) => {
        const definition = stepDefinition(step.definition);
        if (!definition.holdPoint || states[index].done) return;
        const missing = definition.evidence.filter(requirement => !step.evidence.some(evidence => evidence.requirementKey === requirement.key));
        // A hold point that cannot be advanced for want of its proof is where covering work would begin
        // without it - the pre-cover failure this system exists to prevent.
        if (states[index].priorReady && missing.length) {
          points.push(`${item.scopeItem.job.jobName} · ${item.scopeItem.sourceLineRef}: "${definition.title}" is due next and still needs ${missing.map(requirement => requirement.label).join(", ")}`);
          sources.push({type: "WORK_PACKAGE", id: item.id, label: `${item.scopeItem.job.jobName} · ${item.scopeItem.sourceLineRef}`});
        }
      });
    }
    return { question, title: "What is about to be covered without its evidence?", state: points.length ? "ANSWERED" : "NOTHING_RECORDED",
      answer: points.length ? `${label(points.length, "hold point is", "hold points are")} next in line with proof still missing.` : "Every hold point that is next in line has its required proof recorded.",
      points, sources };
  }

  if (question === "ready-to-start") {
    if (!subject.jobId) return { question, title: "Can this job start?", state: "NEEDS_A_SUBJECT", answer: "Name a job to answer this.", points: [], sources: [] };
    const readiness = await jobReadiness(db, subject.jobId);
    const notReady = readiness.items.filter(item => item.state !== "READY");
    return { question, title: `Can ${readiness.job.jobName} start?`, state: "ANSWERED",
      answer: readiness.canStart ? `Every readiness item is proven: ${readiness.score.ready} of ${readiness.score.total} recorded as ready, and nothing is left unrecorded.`
        : `${readiness.score.percentReady}% ready: ${readiness.score.ready} of ${readiness.score.total} items are proven, ${readiness.score.blocked} are blocked and ${readiness.score.unrecorded} cannot be judged from the record${readiness.job.startDate ? `, against a planned start of ${readiness.job.startDate}` : ""}.`,
      points: notReady.map(item => `${item.title}: ${item.detail}`),
      sources: notReady.flatMap(item => item.sources).slice(0, 12) };
  }

  if (question === "selections-at-risk") {
    const risks = (await selectionRisk(db, {jobId: subject.jobId})).filter(risk => risk.state !== "DECIDED");
    const overdue = risks.filter(risk => risk.state === "OVERDUE");
    const undated = risks.filter(risk => risk.state === "NOT_DATED");
    return { question, title: "Which selections are at risk?",
      state: !risks.length ? "NOTHING_RECORDED" : "ANSWERED",
      answer: !risks.length ? "Every recorded selection is decided."
        : `${label(overdue.length, "selection is", "selections are")} past the date they had to be ordered by${undated.length ? `, and ${label(undated.length, "selection has", "selections have")} no need date at all` : ""}.`,
      points: risks.map(risk => `${risk.jobName} · ${risk.category} ${risk.itemName}: ${risk.detail}`),
      sources: risks.map(risk => ({type: "SELECTION", id: risk.itemId, label: `${risk.category} ${risk.itemName}`})) };
  }

  if (question === "property-memory" || question === "job-status") {
    const jobId = subject.jobId;
    if (!jobId) return { question, title: question === "property-memory" ? "What do we know about this property?" : "Where does this job stand?",
      state: "NEEDS_A_SUBJECT", answer: "Name a job to answer this.", points: [], sources: [] };
    const job = await db.job.findFirst({ where: { id: jobId, organizationId: DEFAULT_ORG_ID },
      include: { property: true, scopeItems: { include: { workPackage: { select: { id: true, steps: { select: { id: true, evidence: { select: { id: true } }, reviews: { select: { id: true } } } } } } } } } });
    if (!job) return { question, title: "Record", state: "NOTHING_RECORDED", answer: "That job is not in this company.", points: [], sources: [] };
    if (question === "job-status") {
      const accepted = job.scopeItems.filter(item => item.workPackage).flatMap(item => item.workPackage!.steps).filter(step => step.reviews.length).length;
      const total = job.scopeItems.filter(item => item.workPackage).flatMap(item => item.workPackage!.steps).length;
      const evidence = job.scopeItems.filter(item => item.workPackage).flatMap(item => item.workPackage!.steps).flatMap(step => step.evidence).length;
      return { question, title: `Where does ${job.jobName} stand?`, state: "ANSWERED",
        answer: `${job.jobStatus.replaceAll("_", " ").toLowerCase()}, contract ${job.contractAmount.toFixed(2)}, ${accepted} of ${total} ordered steps reviewed, ${evidence} pieces of evidence recorded.`,
        points: [`Property: ${job.property?.propertyAddress ?? "not recorded"}`], sources: [{type: "JOB", id: job.id, label: job.jobName}] };
    }
    const memory = await memoryFor(db, {subjectType: "PROPERTY", subjectId: job.propertyId ?? "", includeProposals: true});
    const approved = memory.filter(record => record.status === "APPROVED");
    return { question, title: `What do we know about ${job.property?.propertyAddress ?? job.jobName}?`, state: approved.length ? "ANSWERED" : "NOTHING_RECORDED",
      answer: approved.length ? `${label(approved.length, "approved record is", "approved records are")} held about this property${memory.length > approved.length ? `, with ${memory.length - approved.length} proposal${memory.length - approved.length === 1 ? "" : "s"} still awaiting review` : ""}.`
        : "Nothing has been approved about this property yet.",
      points: memory.map(record => `${record.status.toLowerCase()} ${record.kind.toLowerCase().replaceAll("_", " ")}${record.stale ? " (stale: its source has changed since it was recorded)" : ""}: ${record.statement}`),
      sources: memory.flatMap(record => record.sources.map(source => ({type: source.type, id: source.id, label: source.label}))) };
  }

  if (question === "cost-overruns") {
    const candidates = await varianceLearning(db, DEFAULT_ORG_ID);
    // A comparison that has been reviewed and retained is no longer in the queue, which is not the same as
    // there being too little data behind it. The answer says which of the two it is.
    const retained = candidates.length ? [] : await db.costObservation.findMany({ where: { organizationId: DEFAULT_ORG_ID, layer: "EXPECTED_DIRECT_COST" }, select: { id: true, name: true, importedAt: true, content: true } });
    const recommendations = retained.filter(row => (row.content as {sourceKind?: string} | null)?.sourceKind === "FLIPSIDE_RECOMMENDATION");
    return { question, title: "Which scopes are running over estimate?", state: candidates.length ? "ANSWERED" : "NOTHING_RECORDED",
      answer: candidates.length ? `${label(candidates.length, "comparison is", "comparisons are")} supported by enough completed jobs to state.`
        : recommendations.length ? `${label(recommendations.length, "comparison has", "comparisons have")} already been reviewed and retained; nothing is waiting on this now.`
        : "No comparison yet has enough comparable completed jobs behind it.",
      points: candidates.length ? candidates.map(candidate => candidate.statement)
        : recommendations.map(row => `Retained on ${row.importedAt.toISOString().slice(0, 10)}: ${row.name}`),
      sources: candidates.length ? candidates.flatMap(candidate => candidate.jobs.map(job => ({type: "JOB", id: job.id, label: job.name})))
        : recommendations.map(row => ({type: "COST_OBSERVATION", id: row.id, label: row.name})) };
  }

  // decisions-waiting: the three things that need a person, from three different records.
  const [requests, unapplied, proposals] = await Promise.all([
    db.activity.findMany({ where: { job: { organizationId: DEFAULT_ORG_ID }, isOutOfScope: true, completedAt: null }, select: { id: true, subject: true, job: { select: { id: true, jobName: true } } } }),
    db.changeOrder.findMany({ where: { job: { organizationId: DEFAULT_ORG_ID }, status: { in: ["DRAFT", "SENT"] } }, select: { id: true, changeOrderTitle: true, status: true, addedCost: true, job: { select: { id: true, jobName: true } } } }),
    db.memoryRecord.findMany({ where: { organizationId: DEFAULT_ORG_ID, status: "PROPOSED" }, select: { id: true, statement: true, subjectLabel: true } }),
  ]);
  const points = [
    ...requests.map(request => `${request.job?.jobName ?? "a job"}: an unpriced field request is open - ${request.subject}`),
    ...unapplied.map(order => `${order.job.jobName}: change "${order.changeOrderTitle}" is ${order.status.toLowerCase()} at ${order.addedCost.toFixed(2)}`),
    ...proposals.map(record => `Memory proposal about ${record.subjectLabel} awaits review: ${record.statement.slice(0, 120)}`),
  ];
  return { question, title: "What is waiting on a person?", state: points.length ? "ANSWERED" : "NOTHING_RECORDED",
    answer: points.length ? `${label(points.length, "decision is", "decisions are")} waiting${proposals.length ? `, including ${label(proposals.length, "memory proposal", "memory proposals")} only the owner can approve` : ""}.` : "Nothing is waiting: no unpriced requests, unsigned changes or unreviewed memory.",
    points, sources: [...requests.map(request => ({type: "ACTIVITY", id: request.id, label: request.subject})), ...unapplied.map(order => ({type: "CHANGE_ORDER", id: order.id, label: order.changeOrderTitle})), ...proposals.map(record => ({type: "MEMORY", id: record.id, label: record.subjectLabel}))] };
}

/** Every question, answered - what the Scout page shows. */
export async function scoutBriefing(db: PrismaClient, subject: {jobId?: string; propertyId?: string} = {}) {
  const answers: ScoutAnswer[] = [];
  for (const question of SCOUT_QUESTIONS) answers.push(await scoutAnswer(db, question, subject));
  return answers;
}
