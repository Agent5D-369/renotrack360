import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {SCOUT_QUESTIONS, scoutAnswer, scoutBriefing} from '../lib/scout';
import {memoryFor, proposeMemory, reviewMemory} from '../lib/memory';
import {getOwnedPackage, packageProgress, reviewWorkStep, submitStepEvidence} from '../lib/work-package';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_scout');
const org = 'flipside-org';
const owner = 'scout-owner';
const root = '.preservation';

const step = (key: string, title: string, holdPoint: boolean, evidence: Array<{key: string; label: string; kind: string}>) => ({
  key, title, instructions: `Synthetic instruction for ${title}.`, holdPoint, condition: null,
  evidence: evidence.map(item => ({...item, required: true})), qualityRequirements: [`Synthetic quality expectation for ${title}.`],
  inspectionPoint: holdPoint, definitionOfDone: `Synthetic definition of done for ${title}.`,
});

before(async () => {
  await db.organization.create({data: {id: org, name: 'Scout fixture'}});
  await db.user.create({data: {id: owner, email: `${owner}@example.invalid`, role: 'OWNER', organizationId: org, memberships: {create: {organizationId: org, role: 'OWNER', status: 'ACTIVE'}}}});
});
after(() => db.$disconnect());

async function fixture() {
  const property = await db.property.create({data: {organizationId: org, propertyAddress: '2 Scout Lane', city: 'Austin', state: 'TX', zip: '78757', propertyType: 'SINGLE_FAMILY_HOME', currentCondition: 'Synthetic condition'}});
  const job = await db.job.create({data: {organizationId: org, jobName: 'Synthetic scout job', propertyId: property.id, jobStatus: 'ROUGH_IN', contractAmount: '10000', amountPaid: '0', balanceDue: '10000'}});
  const phase = await db.renovationPhase.create({data: {jobId: job.id, phaseNumber: 1, phaseName: 'Synthetic phase'}});
  const version = await db.workItemVersion.create({data: {organizationId: org, templateCode: `SCOUT-${randomUUID().slice(0, 8)}`, revision: 1, name: 'Synthetic scout work', contentDigest: 'a'.repeat(64), content: {}, adoptedById: owner}});
  const price = await db.priceSnapshot.create({data: {organizationId: org, requestId: randomUUID(), inputDigest: 'b'.repeat(64), createdById: owner, name: 'Synthetic scout price', policyVersion: 'synthetic', basis: 'Synthetic basis for the scout fixture.', inputs: {}, directCost: '6000', riskAmount: '0', riskAdjustedDirectCost: '6000', targetMarginPercent: '40', sellingPrice: '10000', grossProfit: '4000'}});
  const file = await db.fileAsset.create({data: {organizationId: org, entityType: 'JOB', entityId: job.id, fileName: 'scope.pdf', mimeType: 'application/pdf', size: 10, url: '/api/files/synthetic', storageProvider: 'private-volume', storageKey: randomUUID(), sha256: 'c'.repeat(64), uploadedByUserId: owner}});
  const scope = await db.scopeItem.create({data: {organizationId: org, jobId: job.id, requestId: randomUUID(), inputDigest: 'd'.repeat(64), sourceLineRef: 'scout line', sourceFileId: file.id, sourceSha256: file.sha256!, workItemVersionId: version.id, priceSnapshotId: price.id, amount: '10000', reviewedById: owner, content: {title: 'Synthetic scout scope'}}});
  const work = await db.workPackage.create({data: {scopeItemId: scope.id, phaseId: phase.id, createdById: owner, steps: {create: [
    {position: 0, templateKey: 'released', definition: step('released', 'Released step', true, [{key: 'release-record', label: 'Release record', kind: 'REVIEW'}])},
    {position: 1, templateKey: 'covering', definition: step('covering', 'Covering hold point', true, [{key: 'covering-detail', label: 'Covering detail record', kind: 'RECORD'}])},
  ]}}});
  const [released] = await db.workStepInstance.findMany({where: {workPackageId: work.id}, orderBy: {position: 'asc'}});
  await submitStepEvidence(db, owner, work.id, released.id, {requestId: randomUUID(), requirementKey: 'release-record', notes: 'Synthetic release record for the scout fixture.', sourceFileId: ''}, root);
  const current = packageProgress(await getOwnedPackage(db, work.id))[0];
  await reviewWorkStep(db, owner, work.id, released.id, {requestId: randomUUID(), reviewedDigest: current.reviewDigest, outcome: 'ACCEPTED', reason: 'Synthetic acceptance so the next hold point becomes due.'}, root);
  return {job, property, work};
}

test('Scout answers from the records and names them, and says plainly when there is nothing', async () => {
  const f = await fixture();
  const covering = await scoutAnswer(db, 'work-about-to-be-covered', {jobId: f.job.id});
  assert.equal(covering.state, 'ANSWERED');
  assert.match(covering.answer, /hold point is next in line/);
  assert.match(covering.points.join('\n'), /Covering hold point" is due next and still needs Covering detail record/);
  assert.deepEqual(covering.sources, [{type: 'WORK_PACKAGE', id: f.work.id, label: 'Synthetic scout job · scout line'}]);

  const blocked = await scoutAnswer(db, 'blocked-work');
  assert.equal(blocked.state, 'NOTHING_RECORDED', 'nothing stopped is reported as nothing stopped, not as silence');
  assert.match(blocked.answer, /No step on an active job is currently stopped/);

  // Stop the covering step and it is reported, with the reason the person gave.
  const coveringStep = (await db.workStepInstance.findMany({where: {workPackageId: f.work.id}, orderBy: {position: 'asc'}}))[1];
  const progress = packageProgress(await getOwnedPackage(db, f.work.id)).find(value => value.step.id === coveringStep.id)!;
  await reviewWorkStep(db, owner, f.work.id, coveringStep.id, {requestId: randomUUID(), reviewedDigest: progress.reviewDigest, outcome: 'BLOCKED', reason: 'Synthetic problem: the substrate is not what the plan assumed on site.'}, root);
  const stopped = await scoutAnswer(db, 'blocked-work');
  assert.equal(stopped.state, 'ANSWERED');
  assert.match(stopped.points.join('\n'), /step 2 "Covering hold point" is stopped, reported by Synthetic problem/);

  // Reopened and accepted: the step is no longer stopped, and Scout must stop saying it is. Reading the
  // *oldest* review instead of the newest is what made this answer wrong before it was fixed.
  for (const requirement of progress.definition.evidence) {
    await submitStepEvidence(db, owner, f.work.id, coveringStep.id, {requestId: randomUUID(), requirementKey: requirement.key,
      notes: 'Synthetic evidence recorded after the problem was resolved on site.', sourceFileId: ''}, root);
  }
  const ready = packageProgress(await getOwnedPackage(db, f.work.id)).find(value => value.step.id === coveringStep.id)!;
  await reviewWorkStep(db, owner, f.work.id, coveringStep.id, {requestId: randomUUID(), reviewedDigest: ready.reviewDigest, outcome: 'ACCEPTED', reason: 'The problem was resolved and the work reviewed and accepted.'}, root);
  const resolved = await scoutAnswer(db, 'blocked-work');
  assert.equal(resolved.state, 'NOTHING_RECORDED', 'a step that was reopened and accepted is no longer reported as stopped');
});

test('memory reaches Scout with its provenance, and a proposal is not presented as knowledge', async () => {
  const f = await fixture();
  const approved = await proposeMemory(db, owner, {kind: 'SOURCE_FACT', subjectType: 'PROPERTY', subjectId: f.property.id, subjectLabel: '2 Scout Lane',
    statement: 'The property was built with a single bathroom and a galvanised supply.', basis: 'Recorded from the property condition and the original scope notes.',
    sources: [{type: 'PROPERTY', id: f.property.id, label: 'anything'}]});
  await reviewMemory(db, owner, approved.id, {decision: 'approve', note: 'Approved: this is what the house was actually like when the work started.'});
  const proposal = await proposeMemory(db, owner, {kind: 'INTERPRETATION', subjectType: 'PROPERTY', subjectId: f.property.id, subjectLabel: '2 Scout Lane',
    statement: 'The plumbing is likely to be replaced entirely on the next job too.', basis: 'A guess recorded to test that proposals are labelled as proposals.',
    sources: [{type: 'PROPERTY', id: f.property.id, label: 'anything'}]});
  const memory = await scoutAnswer(db, 'property-memory', {jobId: f.job.id});
  assert.equal(memory.state, 'ANSWERED');
  assert.match(memory.answer, /1 approved record is held about this property, with 1 proposal still awaiting review/);
  assert.match(memory.points.join('\n'), /approved source fact: The property was built/);
  assert.match(memory.points.join('\n'), /proposed interpretation: The plumbing is likely/);
  assert.equal(memory.sources.length, 2, 'the answer names the records it came from');
  assert.notEqual(proposal.id, approved.id);
  const proposals = await memoryFor(db, {includeProposals: true});
  assert.equal(proposals.filter(record => record.status === 'PROPOSED').length, 1, 'the proposal is still a proposal, not knowledge');
});

test('the briefing answers every question, and waiting decisions come from the records that hold them', async () => {
  const f = await fixture();
  await db.activity.create({data: {relatedJobId: f.job.id, activityType: 'NOTE', isOutOfScope: true, subject: 'Synthetic field request', body: 'Synthetic unpriced request recorded for the briefing test.'}});
  await db.changeOrder.create({data: {jobId: f.job.id, changeOrderTitle: 'Synthetic unsigned change', reason: 'Synthetic reason recorded for the briefing test.', addedCost: '500', addedTime: 0, status: 'DRAFT'}});
  await proposeMemory(db, owner, {kind: 'LESSON', subjectType: 'JOB', subjectId: f.job.id, subjectLabel: f.job.jobName,
    statement: 'Synthetic lesson proposed for the briefing test.', basis: 'Synthetic basis recorded for the briefing test.',
    sources: [{type: 'JOB', id: f.job.id, label: f.job.jobName}]});
  const briefing = await scoutBriefing(db, {jobId: f.job.id});
  assert.equal(briefing.length, SCOUT_QUESTIONS.length);
  const waiting = briefing.find(answer => answer.question === 'decisions-waiting')!;
  assert.equal(waiting.state, 'ANSWERED');
  assert.match(waiting.points.join('\n'), /unpriced field request is open - Synthetic field request/);
  assert.match(waiting.points.join('\n'), /change "Synthetic unsigned change" is draft at 500\.00/);
  assert.match(waiting.points.join('\n'), /Memory proposal about .* awaits review/);
  assert.match(waiting.answer, /memory proposal/);
  const status = briefing.find(answer => answer.question === 'job-status')!;
  assert.equal(status.state, 'ANSWERED');
  assert.match(status.answer, /2 of 2 ordered steps reviewed|1 of 2 ordered steps reviewed/);
  const memory = briefing.find(answer => answer.question === 'property-memory')!;
  assert.equal(memory.state, 'NOTHING_RECORDED', 'no approved memory about this property is reported as none');
  assert.equal(briefing.find(answer => answer.question === 'cost-overruns')!.state, 'NOTHING_RECORDED');
});
