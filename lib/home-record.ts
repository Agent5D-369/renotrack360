import { Prisma, PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { calculateBillingMilestones, companyBillingSchedule } from "./billing-schedule";
import { orderedReviewState, packageStatusSelect, stepDefinition } from "./work-package";
import { memoryFor } from "./memory";

/**
 * The Home Record: a permanent account of one house, assembled from the job's own records.
 *
 * Two rules hold this together. It claims nothing it cannot point at - every line names the record it
 * came from and who recorded it - and it says what is missing rather than leaving a gap that reads as
 * completeness. A section with no records is reported as not recorded, and a step with no evidence is
 * reported as open. This is the surface a homeowner keeps after the warranty ends, so an invented
 * warranty term or a hidden open hold point would be worse than an empty section.
 */

export type HomeRecordSectionState = "RECORDED" | "PARTIAL" | "NOT_RECORDED";
export type HomeRecordSection = { key: string; title: string; state: HomeRecordSectionState; summary: string; lines: string[] };

const dec = (value: unknown) => new Prisma.Decimal(value as Prisma.Decimal.Value);
const money = (value: unknown) => `$${dec(value ?? 0).toFixed(2)}`;
const day = (value: Date | null | undefined) => (value ? value.toISOString().slice(0, 10) : null);
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export async function assembleHomeRecord(db: PrismaClient, jobId: string) {
  const job = await db.job.findFirst({
    where: { id: jobId },
    include: {
      organization: true, clientProfile: true, property: true, approvedQuote: { include: { lineItems: { orderBy: { id: "asc" } } } },
      phases: { orderBy: { phaseNumber: "asc" }, include: { workPackages: { select: packageStatusSelect } } },
      scopeItems: { include: { workPackage: { select: { id: true, ...packageStatusSelect } }, workItemVersion: true } },
      changeOrders: { orderBy: { createdAt: "asc" }, include: { appliedChange: { include: { snapshot: true } }, priceSnapshot: true } },
      jobPhotos: { orderBy: { takenAt: "asc" } },
      permits: { orderBy: { createdAt: "asc" } },
      selectionSheets: { include: { items: true } },
      invoices: { orderBy: { invoiceNumber: "asc" }, include: { payments: true } },
      actualCosts: { orderBy: { createdAt: "asc" } },
      tasks: { orderBy: { createdAt: "asc" } },
      weeklyReports: { where: { publications: { some: {} } }, orderBy: { weekEnding: "asc" }, select: { weekEnding: true, publications: { orderBy: { revision: "desc" }, take: 1 } } },
    },
  });
  if (!job) throw new Error("Job not found.");

  const estimateConversion = await db.estimateConversion.findUnique({ where: { jobId }, include: { acceptance: { include: { snapshot: true, estimate: true } } } });
  // What the company has learned *and had approved* about this house, which is the point of property
  // memory: the record gets better as the company works on the property. Proposals are internal working
  // records and are not shown to the client; a record whose source has moved is shown as under review.
  const propertyMemory = job.propertyId ? await memoryFor(db, {subjectType: "PROPERTY", subjectId: job.propertyId}) : [];
  const evidenceFiles = await db.fileAsset.findMany({ where: { entityType: "JOB", entityId: jobId }, orderBy: { createdAt: "asc" }, select: { id: true, fileName: true, mimeType: true, createdAt: true, notes: true } });
  const steps = await db.workStepInstance.findMany({ where: { workPackage: { scopeItem: { jobId } } }, orderBy: { position: "asc" },
    select: { id: true, position: true, templateKey: true, definition: true, evidence: { orderBy: { createdAt: "asc" } }, reviews: { orderBy: { sequence: "desc" } }, workPackage: { select: { id: true, scopeItem: { select: { id: true, sourceLineRef: true } } } } } });
  // A step's acceptance depends on the reviews before it, so the chain is settled per package over the
  // whole ordered set. Settling one step at a time reads every step except the first as unaccepted, which
  // is how this record first under-reported the work it was describing.
  const stateOf = new Map<string, ReturnType<typeof orderedReviewState>[number]>();
  const byPackage = new Map<string, typeof steps>();
  for (const step of steps) byPackage.set(step.workPackage.id, [...(byPackage.get(step.workPackage.id) ?? []), step]);
  for (const packageSteps of byPackage.values()) for (const value of orderedReviewState(packageSteps)) stateOf.set(value.step.id, value);

  const sections: HomeRecordSection[] = [];

  // 1. The house, as found and as worked on.
  const property = job.property;
  sections.push({
    key: "property", title: "The house", state: property ? "RECORDED" : "NOT_RECORDED",
    summary: property ? `${property.propertyAddress ?? "Address not recorded"}, ${property.city ?? ""} ${property.zip ?? ""}`.trim() : "No property is attached to this job.",
    lines: [
      property?.propertyType ? `Type: ${property.propertyType}` : "Type: not recorded",
      property?.currentCondition ? `Condition as found: ${property.currentCondition}` : "Condition as found: not recorded",
      property?.renovationGoal ? `The brief: ${property.renovationGoal}` : "The brief: not recorded",
    ],
  });

  // 2. The agreement: what was agreed, at what price, and by whom.
  const acceptance = estimateConversion?.acceptance ?? null;
  const applied = job.changeOrders.filter(order => order.appliedChange);
  sections.push({
    key: "agreement", title: "The agreement", state: applied.length ? "RECORDED" : acceptance ? "RECORDED" : "PARTIAL",
    summary: `Current contract ${money(job.contractAmount)}${applied.length ? ` including ${applied.length} approved change${applied.length === 1 ? "" : "s"}` : ""}.`,
    lines: [
      acceptance ? `Original accepted price ${money(dec(acceptance.snapshot.content ? (acceptance.snapshot.content as { total?: string }).total ?? job.contractAmount : job.contractAmount))}, signed by ${acceptance.signerName} on ${day(acceptance.acceptedAt)}.` : "The original accepted proposal is not retained on this job; the contract figure is the job record's own.",
      ...job.approvedQuote?.lineItems.map(item => `${item.scopeArea}: ${money(item.totalTarget)} as agreed at the outset.`) ?? [],
      ...applied.map(order => `${order.changeOrderTitle}: ${money(order.appliedChange!.amount)} ${order.appliedChange!.amount.gte(0) ? "added" : "credited"}, approved by ${order.appliedChange!.signerName} on ${day(order.appliedChange!.createdAt)}${order.appliedChange!.addedDays ? `, ${order.appliedChange!.addedDays} added days` : ""}.`),
      ...job.changeOrders.filter(order => !order.appliedChange).map(order => `${order.changeOrderTitle}: ${money(order.addedCost)} - ${order.status.toLowerCase()}, not applied to the contract.`),
    ],
  });

  // 3. The work, step by step, with the proof that was recorded for it.
  const workLines: string[] = [];
  let evidencedSteps = 0, openSteps = 0, releasedHoldPoints = 0, openHoldPoints = 0;
  for (const scope of job.scopeItems) {
    if (!scope.workPackage) { workLines.push(`${scope.sourceLineRef}: scope retained, no ordered work generated.`); continue; }
    const packageSteps = steps.filter(step => step.workPackage.id === scope.workPackage!.id);
    workLines.push(`${scope.sourceLineRef} - ${money(scope.amount)}, planned from ${scope.workItemVersion.name} (revision ${scope.workItemVersion.revision}).`);
    for (const step of packageSteps) {
      const definition = stepDefinition(step.definition);
      const state = stateOf.get(step.id)!;
      if (state.done) evidencedSteps += 1; else openSteps += 1;
      if (definition.holdPoint) { if (state.done) releasedHoldPoints += 1; else openHoldPoints += 1; }
      workLines.push(`  ${step.position + 1}. ${definition.title} - ${state.state.replaceAll("_", " ")}${definition.holdPoint ? " (hold point)" : ""}${state.done ? "" : ", not released"}.`);
      for (const evidence of step.evidence) {
        const label = definition.evidence.find(item => item.key === evidence.requirementKey)?.label ?? evidence.requirementKey;
        workLines.push(`     Evidence: ${label} - recorded by ${evidence.submittedByName} on ${day(evidence.createdAt)}${evidence.sourceFileId ? ", original file retained" : ", written record only"}. ${evidence.notes.slice(0, 200).trim()}`);
      }
      for (const review of step.reviews.slice(0, 1)) workLines.push(`     Review: ${review.outcome.replaceAll("_", " ")} by ${review.reviewedByName} on ${day(review.createdAt)} - ${review.reason}`);
    }
  }
  sections.push({
    key: "work", title: "The work and the proof", state: steps.length ? (openSteps ? "PARTIAL" : "RECORDED") : "NOT_RECORDED",
    summary: steps.length ? `${steps.length} ordered steps: ${evidencedSteps} accepted, ${openSteps} still open. ${releasedHoldPoints} hold point${releasedHoldPoints === 1 ? "" : "s"} released, ${openHoldPoints} open.` : "No ordered work has been mapped for this job.",
    lines: workLines,
  });

  // 4. Photographs, including what was recorded before work was covered.
  const preCoverEvidence = steps.filter(step => /pre-cover|detail-photos|substrate|installation-photos/.test(step.templateKey + step.evidence.map(item => item.requirementKey).join(" ")))
    .flatMap(step => step.evidence).filter(item => item.sourceFileId);
  sections.push({
    key: "photographs", title: "Photographs", state: job.jobPhotos.length || evidenceFiles.length ? "RECORDED" : "NOT_RECORDED",
    summary: `${job.jobPhotos.length} project photographs and ${evidenceFiles.length} retained files on the job.`,
    lines: [
      ...job.jobPhotos.map(photo => `${day(photo.takenAt)} - ${photo.roomArea ?? photo.label}: ${photo.caption ?? photo.url}`),
      ...preCoverEvidence.map(evidence => `${day(evidence.createdAt)} - recorded before covering, by ${evidence.submittedByName}: ${evidence.notes.slice(0, 140)}`),
      ...evidenceFiles.filter(file => !preCoverEvidence.some(evidence => evidence.sourceFileId === file.id)).map(file => `${day(file.createdAt)} - retained file ${file.fileName} (${file.mimeType}).`),
    ],
  });

  // 5. Permits and inspections.
  sections.push({
    key: "permits", title: "Permits and inspections", state: job.permits.length ? "RECORDED" : "NOT_RECORDED",
    summary: job.permits.length ? `${job.permits.length} permit record${job.permits.length === 1 ? "" : "s"}.` : "No permit or inspection record is held against this job.",
    lines: job.permits.map(permit => `${permit.permitName}${permit.jurisdiction ? ` (${permit.jurisdiction})` : ""} - ${permit.status.replaceAll("_", " ")}${permit.permitNumber ? `, number ${permit.permitNumber}` : ""}${permit.approvedAt ? `, issued ${day(permit.approvedAt)}` : ""}${permit.inspectionDate ? `, inspected ${day(permit.inspectionDate)}` : ""}.`),
  });

  // 6. Selections: what was chosen, from whom, and what it did to the allowance.
  const selections = job.selectionSheets.flatMap(sheet => sheet.items);
  sections.push({
    key: "selections", title: "Selections", state: selections.length ? "RECORDED" : "NOT_RECORDED",
    summary: selections.length ? `${selections.length} recorded selections.` : "No selections are recorded on this job.",
    lines: selections.map(item => `${item.roomArea ? `${item.roomArea} - ` : ""}${item.itemName}: allowance ${money(item.allowanceAmount)}, chosen ${money(item.targetBudget)}${item.selectedVendor ? ` from ${item.selectedVendor}` : ""}${item.selectedSku ? `, ${item.selectedSku}` : ""} - ${item.decisionStatus.replaceAll("_", " ").toLowerCase()}, ${item.procurementStatus.toLowerCase()}${item.priceVariance.toNumber() ? `, variance ${money(item.priceVariance)}` : ""}.`),
  });

  // 7. Money: the invoices, what was paid, and the draws the contract implies.
  const schedule = companyBillingSchedule(job.organization.defaultPaymentSchedule);
  const draws = calculateBillingMilestones(job.contractAmount.toFixed(2), schedule);
  const paid = job.invoices.flatMap(invoice => invoice.payments);
  sections.push({
    key: "money", title: "Invoices, payments and draws", state: job.invoices.length ? "RECORDED" : "NOT_RECORDED",
    summary: job.invoices.length ? `${job.invoices.length} invoice${job.invoices.length === 1 ? "" : "s"}, ${money(paid.reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0)))} recorded as received.` : "No invoice or payment record is held against this job.",
    lines: [
      ...job.invoices.map(invoice => `Invoice ${invoice.invoiceNumber}: ${money(invoice.total)}, balance ${money(invoice.balanceDue)} (${invoice.status.toLowerCase()}).`),
      ...paid.map(payment => `Received ${money(payment.amount)} on ${day(payment.paymentDate ?? payment.createdAt)} (${payment.status.toLowerCase()}).`),
      `Draws implied by the contract: ${draws.map(draw => `${draw.percent}% ${money(draw.amount)}`).join(", ")}.`,
    ],
  });

  // 8. Closeout: estimate against actual, and the walkthrough.
  const estimated = job.actualCosts.filter(cost => cost.estimatedAmount !== null);
  const estimatedTotal = estimated.reduce((sum, cost) => sum.plus(cost.estimatedAmount!), new Prisma.Decimal(0));
  const actualTotal = estimated.reduce((sum, cost) => sum.plus(cost.actualAmount), new Prisma.Decimal(0));
  const variancePercent = estimatedTotal.gt(0) ? actualTotal.minus(estimatedTotal).div(estimatedTotal).mul(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP) : null;
  const publications = job.weeklyReports.flatMap(report => report.publications.map(publication => ({ weekEnding: report.weekEnding, publication })));
  sections.push({
    key: "closeout", title: "Closeout", state: estimated.length ? "RECORDED" : "NOT_RECORDED",
    summary: variancePercent === null ? "No recorded actual costs to compare against the estimate." : `${money(estimatedTotal)} estimated against ${money(actualTotal)} actual - ${variancePercent.toFixed(2)}% ${variancePercent.gte(0) ? "over" : "under"}.`,
    lines: [
      ...job.actualCosts.map(cost => `${cost.description}: ${money(cost.estimatedAmount ?? 0)} estimated, ${money(cost.actualAmount)} actual${cost.source ? ` (${cost.source})` : ""}.`),
      `Job status ${job.jobStatus.replaceAll("_", " ").toLowerCase()}, phases ${job.phases.map(phase => `${phase.phaseNumber} ${phase.phaseName} ${phase.status.replaceAll("_", " ").toLowerCase()}`).join("; ")}.`,
      job.tasks.length ? `${job.tasks.length} recorded tasks: ${job.tasks.filter(task => task.status === "COMPLETE").length} complete.` : "No task-level punch record is held; phase status is the record for this job.",
    ],
  });

  // 9. What the family was told while it was happening.
  sections.push({
    key: "reports", title: "What you were told, as it happened", state: publications.length ? "RECORDED" : "NOT_RECORDED",
    summary: publications.length ? `${publications.length} published weekly report${publications.length === 1 ? "" : "s"}.` : "No weekly report has been published to this client.",
    lines: publications.map(({ weekEnding, publication }) => `Week ending ${day(weekEnding)}: ${(publication.clientSummary ?? publication.workCompleted).slice(0, 240)}`),
  });

  // 10. Service history. Deliberately empty, and it says so.
  sections.push({
    key: "service", title: "Warranty and service history", state: "NOT_RECORDED",
    summary: "No warranty term or service visit is held against this job yet.",
    lines: ["Warranty terms and the first service visits are recorded here as they happen. Nothing is listed until it exists."],
  });

  // 11. What the company knows about this house, from its own approved record of it.
  sections.push({
    key: "memory", title: "What we know about this house", state: propertyMemory.length ? "RECORDED" : "NOT_RECORDED",
    summary: propertyMemory.length ? `${propertyMemory.length} approved record${propertyMemory.length === 1 ? "" : "s"} about this property, each naming the records it came from.`
      : "Nothing has been approved about this house yet. As the company learns something about it and reviews it, it appears here.",
    lines: propertyMemory.map(record => `${record.statement} — ${record.kind.toLowerCase().replaceAll("_", " ")}${record.stale ? ", under review: a record it came from has changed since it was written" : ""}.`),
  });

  const coverage = {
    orderedSteps: steps.length, acceptedSteps: evidencedSteps, openSteps,
    releasedHoldPoints, openHoldPoints,
    photographs: job.jobPhotos.length, retainedFiles: evidenceFiles.length,
    permits: job.permits.length, selections: selections.length,
    invoices: job.invoices.length, publishedReports: publications.length,
    sectionsRecorded: sections.filter(section => section.state === "RECORDED").length,
    sectionsPartial: sections.filter(section => section.state === "PARTIAL").length,
    sectionsNotRecorded: sections.filter(section => section.state === "NOT_RECORDED").length,
  };
  const digest = hash({ job: job.id, contract: job.contractAmount.toFixed(2), coverage,
    agreement: applied.map(order => [order.id, order.appliedChange!.amount.toFixed(2), order.appliedChange!.signerName]),
    work: steps.map(step => [step.id, step.position, step.evidence.length, step.reviews.length]),
    sections: sections.map(section => [section.key, section.state, section.lines.length]) });

  return { job: { id: job.id, jobName: job.jobName, status: job.jobStatus, contract: money(job.contractAmount), organization: job.organization.name,
    client: job.clientProfile?.profileName ?? null, property: property ? `${property.propertyAddress ?? ""}, ${property.city ?? ""} ${property.zip ?? ""}`.trim() : null },
    generatedAt: new Date().toISOString(), digest, coverage, sections };
}

export type HomeRecord = Awaited<ReturnType<typeof assembleHomeRecord>>;
