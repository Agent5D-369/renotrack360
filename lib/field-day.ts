import { PrismaClient } from "@prisma/client";
import { orderedReviewState, scopeContentSchema, stepDefinition } from "./work-package";

/**
 * Today's work, for a phone in a dusty room.
 *
 * The field path exists to make the ordered work usable on site: the package, the step that can
 * actually be done now, what proof that step still needs, and the four things a person may need to do
 * that are not "complete the step" - record a note, photograph something, report a problem, or ask for
 * a decision. It deliberately reports only work that has been mapped and released: a step whose prior
 * hold points are not accepted is not offered as though it could be worked.
 */

export type FieldEvidenceNeed = { key: string; label: string; kind: string; recorded: boolean };
export type FieldStep = {
  stepId: string; position: number; title: string; instructions: string; definitionOfDone: string;
  holdPoint: boolean; state: string; done: boolean; actionable: boolean;
  /** The digest the review action must quote, so a review can never be recorded against a stale record. */
  reviewDigest: string;
  needs: FieldEvidenceNeed[]; missing: FieldEvidenceNeed[];
  latestEvidence: { notes: string; submittedByName: string; recordedAt: string } | null;
};
export type FieldPackage = {
  packageId: string; jobId: string; jobName: string; address: string | null;
  scopeTitle: string; phase: string; steps: FieldStep[];
  nextStep: FieldStep | null; blockedSteps: FieldStep[];
  acceptedSteps: number; totalSteps: number; openHoldPoints: number;
};

export async function assignedFieldWork(db: PrismaClient, organizationId: string) {
  const packages = await db.workPackage.findMany({
    where: { scopeItem: { organizationId, job: { jobStatus: { notIn: ["COMPLETE", "WARRANTY_FOLLOW_UP"] } } } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, createdById: true,
      phase: { select: { phaseNumber: true, phaseName: true } },
      scopeItem: { select: { content: true, job: { select: { id: true, jobName: true, property: { select: { propertyAddress: true } } } } } },
      steps: { orderBy: { position: "asc" }, select: { id: true, position: true, templateKey: true, definition: true,
        evidence: { orderBy: { createdAt: "desc" }, select: { id: true, inputDigest: true, requirementKey: true, notes: true, submittedByName: true, createdAt: true } },
        reviews: { orderBy: { sequence: "desc" }, select: { id: true, outcome: true, evidenceDigest: true, prerequisiteDigest: true } } } },
    },
  });

  const work: FieldPackage[] = packages.map(workPackage => {
    const scope = scopeContentSchema.parse(workPackage.scopeItem.content);
    const states = orderedReviewState(workPackage.steps);
    const steps: FieldStep[] = workPackage.steps.map((step, index) => {
      const definition = stepDefinition(step.definition);
      const state = states[index];
      const needs = definition.evidence.map(requirement => ({
        key: requirement.key, label: requirement.label, kind: requirement.kind,
        recorded: step.evidence.some(evidence => evidence.requirementKey === requirement.key),
      }));
      const latest = step.evidence[0];
      return {
        stepId: step.id, position: step.position, title: definition.title, instructions: definition.instructions,
        definitionOfDone: definition.definitionOfDone, holdPoint: definition.holdPoint, state: state.state, done: state.done,
        reviewDigest: state.reviewDigest,
        // A step can only be worked when everything before it has been accepted, and it is not already done.
        actionable: state.priorReady && !state.done,
        needs, missing: needs.filter(need => !need.recorded),
        latestEvidence: latest ? {notes: latest.notes, submittedByName: latest.submittedByName, recordedAt: latest.createdAt.toISOString()} : null,
      };
    });
    return {
      packageId: workPackage.id, jobId: workPackage.scopeItem.job.id, jobName: workPackage.scopeItem.job.jobName,
      address: workPackage.scopeItem.job.property?.propertyAddress ?? null,
      scopeTitle: scope.title, phase: `${workPackage.phase.phaseNumber}. ${workPackage.phase.phaseName}`,
      steps, nextStep: steps.find(step => step.actionable) ?? null,
      blockedSteps: steps.filter(step => step.state === "BLOCKED"),
      acceptedSteps: steps.filter(step => step.done).length, totalSteps: steps.length,
      openHoldPoints: steps.filter(step => step.holdPoint && !step.done).length,
    };
  });

  const jobs = [...new Map(work.map(item => [item.jobId, item])).keys()].map(jobId => ({
    jobId, jobName: work.find(item => item.jobId === jobId)!.jobName, address: work.find(item => item.jobId === jobId)!.address,
    packages: work.filter(item => item.jobId === jobId),
  }));
  return {
    jobs,
    totals: {
      jobs: jobs.length, packages: work.length,
      workableSteps: work.filter(item => item.nextStep).length,
      blockedSteps: work.reduce((sum, item) => sum + item.blockedSteps.length, 0),
      openHoldPoints: work.reduce((sum, item) => sum + item.openHoldPoints, 0),
    },
  };
}

export type FieldDay = Awaited<ReturnType<typeof assignedFieldWork>>;

/**
 * What a person may do with the step in front of them. Kept here rather than in the page so the rules
 * are stated once: anyone on the crew may record evidence or report a problem; releasing work is the
 * recorded QC reviewer's decision, which is the owner's in this company.
 */
export function fieldStepActions(step: FieldStep, options: {isOwner: boolean}) {
  return {
    canAddEvidence: step.actionable && step.missing.length > 0,
    canReportProblem: step.actionable || step.state === "BLOCKED",
    canRelease: options.isOwner && step.actionable && step.missing.length === 0,
    waitingOn: step.actionable ? null : step.done ? "accepted" : "an earlier hold point",
  };
}
