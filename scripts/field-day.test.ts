import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {assignedFieldWork, fieldStepActions} from '../lib/field-day';
import {getOwnedPackage, packageProgress, reviewWorkStep, submitStepEvidence} from '../lib/work-package';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_field-day');
const org = 'flipside-org';
const root = '.preservation';

const step = (key: string, title: string, holdPoint: boolean, evidence: Array<{key: string; label: string; kind: string}>) => ({
  key, title, instructions: `Synthetic field instruction for ${title}.`, holdPoint, condition: null,
  evidence: evidence.map(item => ({...item, required: true})), qualityRequirements: [`Synthetic field quality expectation for ${title}.`],
  inspectionPoint: holdPoint, definitionOfDone: `Synthetic field definition of done for ${title}.`,
});

before(async () => {
  await db.organization.create({data: {id: org, name: 'Field day fixture'}});
  for (const [id, role, membership] of [['field-owner', 'OWNER', 'OWNER'], ['field-admin', 'ADMIN', 'ADMIN'], ['field-crew', 'FIELD_CREW', 'FIELD_CREW'], ['field-client', 'CLIENT', 'CLIENT']] as const) {
    await db.user.create({data: {id, email: `${id}@example.invalid`, role, organizationId: org, memberships: {create: {organizationId: org, role: membership, status: 'ACTIVE'}}}});
  }
});
after(() => db.$disconnect());

/** A job whose package has an accepted first hold point, then a workable step, then two later steps. */
async function fixture() {
  const property = await db.property.create({data: {organizationId: org, propertyAddress: '9 Field Lane', city: 'Austin', state: 'TX', zip: '78757', propertyType: 'SINGLE_FAMILY_HOME'}});
  const job = await db.job.create({data: {organizationId: org, jobName: 'Synthetic field job', propertyId: property.id, jobStatus: 'ROUGH_IN', contractAmount: '5000', amountPaid: '0', balanceDue: '5000'}});
  const phase = await db.renovationPhase.create({data: {jobId: job.id, phaseNumber: 2, phaseName: 'Rough-in'}});
  const version = await db.workItemVersion.create({data: {organizationId: org, templateCode: `FIELD-${randomUUID().slice(0, 8)}`, revision: 1, name: 'Synthetic field work', contentDigest: 'a'.repeat(64), content: {}, adoptedById: 'field-owner'}});
  const price = await db.priceSnapshot.create({data: {organizationId: org, requestId: randomUUID(), inputDigest: 'b'.repeat(64), createdById: 'field-owner', name: 'Synthetic field price', policyVersion: 'synthetic', basis: 'Synthetic basis for the fixture.', inputs: {}, directCost: '3000', riskAmount: '0', riskAdjustedDirectCost: '3000', targetMarginPercent: '40', sellingPrice: '5000', grossProfit: '2000'}});
  const file = await db.fileAsset.create({data: {organizationId: org, entityType: 'JOB', entityId: job.id, fileName: 'scope.pdf', mimeType: 'application/pdf', size: 10, url: '/api/files/synthetic', storageProvider: 'private-volume', storageKey: randomUUID(), sha256: 'c'.repeat(64), uploadedByUserId: 'field-owner'}});
  const scope = await db.scopeItem.create({data: {organizationId: org, jobId: job.id, requestId: randomUUID(), inputDigest: 'd'.repeat(64), sourceLineRef: `line-${randomUUID().slice(0, 6)}`, sourceFileId: file.id, sourceSha256: file.sha256!, workItemVersionId: version.id, priceSnapshotId: price.id, amount: '5000', reviewedById: 'field-owner', content: {title: 'Synthetic field scope', area: 'Hall bath', quantity: '1', unit: 'each', inclusions: 'Synthetic inclusions for the fixture.', exclusions: 'Synthetic exclusions.', measurementNotes: 'Synthetic measurements.', installerName: 'Crew', installerQualifications: 'Synthetic competence.', authorityRequirements: 'Synthetic authority requirement.'}}});
  const work = await db.workPackage.create({data: {scopeItemId: scope.id, phaseId: phase.id, createdById: 'field-owner', steps: {create: [
    {position: 0, templateKey: 'released', definition: step('released', 'Released hold point', true, [{key: 'release-record', label: 'Release record', kind: 'REVIEW'}])},
    {position: 1, templateKey: 'workable', definition: step('workable', 'Workable step', false, [{key: 'install-record', label: 'Installed product record', kind: 'RECORD'}])},
    {position: 2, templateKey: 'later-hold', definition: step('later-hold', 'Later hold point', true, [{key: 'later-review', label: 'Later review', kind: 'REVIEW'}])},
  ]}}});
  const [released, workable, later] = await db.workStepInstance.findMany({where: {workPackageId: work.id}, orderBy: {position: 'asc'}});
  await submitStepEvidence(db, 'field-owner', work.id, released.id, {requestId: randomUUID(), requirementKey: 'release-record', notes: 'Synthetic release record recorded through the application.', sourceFileId: ''}, root);
  const current = packageProgress(await getOwnedPackage(db, work.id))[0];
  await reviewWorkStep(db, 'field-owner', work.id, released.id, {requestId: randomUUID(), reviewedDigest: current.reviewDigest, outcome: 'ACCEPTED', reason: 'Synthetic acceptance of the release record in the field-day fixture.'}, root);
  return {job, work, released, workable, later};
}

test('the field path offers only the step that can actually be worked, with the proof it still needs', async () => {
  const f = await fixture();
  const day = await assignedFieldWork(db, org);
  const workPackage = day.jobs.flatMap(job => job.packages).find(item => item.packageId === f.work.id)!;
  assert.equal(workPackage.jobId, f.job.id);
  assert.match(workPackage.scopeTitle, /Synthetic field scope/);
  assert.equal(workPackage.phase, '2. Rough-in');
  assert.equal(workPackage.totalSteps, 3);
  assert.equal(workPackage.acceptedSteps, 1);
  assert.equal(workPackage.openHoldPoints, 1, 'only the later hold point is still open');
  assert.equal(workPackage.nextStep!.title, 'Workable step', 'the next actionable step is the one after the accepted hold point');
  assert.deepEqual(workPackage.nextStep!.missing.map(item => item.key), ['install-record']);
  assert.equal(workPackage.steps[0].done, true);
  assert.equal(workPackage.steps[0].actionable, false, 'an accepted step is not offered as work');
  assert.equal(workPackage.steps[1].actionable, true);
  assert.equal(workPackage.steps[2].actionable, false, 'a step behind an open hold point is not offered');
  assert.ok(workPackage.steps[1].latestEvidence === null);
  assert.match(workPackage.steps[0].latestEvidence!.notes, /Synthetic release record/);

  const crew = fieldStepActions(workPackage.nextStep!, {isOwner: false});
  assert.deepEqual(crew, {canAddEvidence: true, canReportProblem: true, canRelease: false, waitingOn: null}, 'the crew may record proof or report a problem, never release work');
  assert.equal(fieldStepActions(workPackage.nextStep!, {isOwner: true}).canRelease, false, 'nothing is released while required proof is missing');
  const complete = {...workPackage.nextStep!, missing: []};
  assert.equal(fieldStepActions(complete, {isOwner: true}).canRelease, true);
  assert.equal(fieldStepActions(complete, {isOwner: false}).canRelease, false);
  assert.equal(fieldStepActions(workPackage.steps[2], {isOwner: true}).waitingOn, 'an earlier hold point');
});

test('a reported problem is surfaced as the problem it is, and a job with no mapped work is not invented', async () => {
  const f = await fixture();
  const empty = await db.job.create({data: {organizationId: org, jobName: 'Synthetic job with no work', jobStatus: 'ROUGH_IN', contractAmount: '1000', amountPaid: '0', balanceDue: '1000'}});
  const workable = packageProgress(await getOwnedPackage(db, f.work.id)).find(value => value.step.templateKey === 'workable')!;
  await reviewWorkStep(db, 'field-owner', f.work.id, f.workable.id, {requestId: randomUUID(), reviewedDigest: workable.reviewDigest, outcome: 'BLOCKED', reason: 'Synthetic problem reported from the field: the substrate is not what the plan assumed.'}, root);
  const day = await assignedFieldWork(db, org);
  const workPackage = day.jobs.flatMap(job => job.packages).find(item => item.packageId === f.work.id)!;
  assert.equal(workPackage.blockedSteps.length, 1);
  assert.equal(workPackage.blockedSteps[0].title, 'Workable step');
  assert.equal(day.totals.blockedSteps, 1);
  assert.equal(fieldStepActions(workPackage.blockedSteps[0], {isOwner: false}).canReportProblem, true, 'a blocked step can still take a report');
  assert.ok(!day.jobs.some(job => job.jobId === empty.id), 'a job with no mapped work does not appear in the field path');
});

test('the crew may record the field work and nothing else', async () => {
  const f = await fixture();
  const evidence = {requestId: randomUUID(), requirementKey: 'install-record', notes: 'Synthetic product record recorded from the phone by the crew.', sourceFileId: ''};
  const recorded = await submitStepEvidence(db, 'field-crew', f.work.id, f.workable.id, evidence, root);
  assert.ok(recorded.id, 'a crew membership may record what happened on site');
  await assert.rejects(() => submitStepEvidence(db, 'field-client', f.work.id, f.workable.id, {...evidence, requestId: randomUUID()}, root), /Field access denied/,
    'a client membership is not field access');

  // Reporting a problem is the crew's, releasing work is not: the QC decision stays with the owner.
  const workable = packageProgress(await getOwnedPackage(db, f.work.id)).find(value => value.step.templateKey === 'workable')!;
  await assert.rejects(() => reviewWorkStep(db, 'field-crew', f.work.id, f.workable.id, {requestId: randomUUID(), reviewedDigest: workable.reviewDigest, outcome: 'ACCEPTED', reason: 'Synthetic attempt by the crew to release work without QC.'}, root), /QC reviewer/);
  await reviewWorkStep(db, 'field-crew', f.work.id, f.workable.id, {requestId: randomUUID(), reviewedDigest: workable.reviewDigest, outcome: 'BLOCKED', reason: 'Synthetic problem reported from the phone by the crew.'}, root);

  // The financial and scope surfaces are unchanged: the crew cannot reach them at all.
  await assert.rejects(() => import('../lib/job-finance').then(({adoptJobFinancialBaseline}) => adoptJobFinancialBaseline(db, 'field-crew', f.job.id, {requestId: randomUUID(), sourceFileId: 'x', reviewedDigest: 'a'.repeat(64), requiredDeposit: '1', reviewReason: 'Synthetic attempt by the crew to touch the financial record.', contractVerified: true, receiptsComplete: true}, root)), /denied|owner/i);
  await assert.rejects(() => import('../lib/work-package').then(({adoptScopePackage, scopeReviewState}) => scopeReviewState(db, f.job.id).then(state => adoptScopePackage(db, 'field-crew', f.job.id, {requestId: randomUUID(), phaseId: 'x', sourceLineRef: `line crew ${randomUUID().slice(0, 6)}`, sourceFileId: 'x', workItemVersionId: 'x', priceSnapshotId: 'x', reviewedDigest: state.digest, agreedAmount: '1', approvedScopeVerified: true, title: 'Synthetic', area: 'Synthetic', quantity: '1', unit: 'each', inclusions: 'Synthetic inclusions for the boundary test.', exclusions: 'Synthetic exclusions.', measurementNotes: 'Synthetic measurements.', installerName: 'Crew', installerQualifications: 'Synthetic competence.', authorityRequirements: 'Synthetic requirement.'}, root))), /denied|owner/i);
});
