import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {assembleHomeRecord} from '../lib/home-record';
import {proposeMemory, reviewMemory} from '../lib/memory';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_home-record');
const org = 'flipside-org';

const step = (key: string, title: string, holdPoint: boolean, evidence: Array<{key: string; label: string; kind: string}>) => ({
  key, title, instructions: `Synthetic instruction for ${title}.`, holdPoint, condition: null,
  evidence: evidence.map(item => ({...item, required: true})), qualityRequirements: [`Synthetic quality expectation for ${title}.`],
  inspectionPoint: holdPoint, definitionOfDone: `Synthetic definition of done for ${title}.`,
});

before(async () => {
  await db.organization.create({data: {id: org, name: 'Home record fixture'}});
  await db.user.create({data: {id: 'record-owner', email: 'record-owner@example.invalid', role: 'OWNER', organizationId: org, memberships: {create: {organizationId: org, role: 'OWNER', status: 'ACTIVE'}}}});
});
after(() => db.$disconnect());

/** A job with one mapped package: one accepted step with evidence, one hold point left open. */
async function fixture() {
  const client = await db.profile.create({data: {organizationId: org, profileName: 'Synthetic Homeowner', profileKind: 'PERSON', profileType: 'HOMEOWNER'}});
  const property = await db.property.create({data: {organizationId: org, propertyAddress: '1 Synthetic Lane', city: 'Austin', state: 'TX', zip: '78757', propertyType: 'SINGLE_FAMILY_HOME', currentCondition: 'Synthetic condition as found', renovationGoal: 'Synthetic renovation brief'}});
  const job = await db.job.create({data: {organizationId: org, jobName: 'Synthetic home record', clientProfileId: client.id, propertyId: property.id, jobStatus: 'PUNCH_LIST', contractAmount: '10000', amountPaid: '2500', balanceDue: '7500'}});
  const phase = await db.renovationPhase.create({data: {jobId: job.id, phaseNumber: 1, phaseName: 'Synthetic phase'}});
  const version = await db.workItemVersion.create({data: {organizationId: org, templateCode: `SYNTHETIC-${randomUUID().slice(0, 8)}`, revision: 1, name: 'Synthetic work', contentDigest: 'a'.repeat(64), content: {}, adoptedById: 'record-owner'}});
  const price = await db.priceSnapshot.create({data: {organizationId: org, requestId: randomUUID(), inputDigest: 'b'.repeat(64), createdById: 'record-owner', name: 'Synthetic price', policyVersion: 'synthetic', basis: 'Synthetic basis for the fixture.', inputs: {}, directCost: '6000', riskAmount: '0', riskAdjustedDirectCost: '6000', targetMarginPercent: '40', sellingPrice: '10000', grossProfit: '4000'}});
  const file = await db.fileAsset.create({data: {organizationId: org, entityType: 'JOB', entityId: job.id, fileName: 'accepted-scope.pdf', mimeType: 'application/pdf', size: 100, url: '/api/files/synthetic', storageProvider: 'private-volume', storageKey: randomUUID(), sha256: 'c'.repeat(64), uploadedByUserId: 'record-owner'}});
  const scope = await db.scopeItem.create({data: {organizationId: org, jobId: job.id, requestId: randomUUID(), inputDigest: 'd'.repeat(64), sourceLineRef: 'contract line 1', sourceFileId: file.id, sourceSha256: file.sha256!, workItemVersionId: version.id, priceSnapshotId: price.id, amount: '10000', reviewedById: 'record-owner', content: {title: 'Synthetic scope'}}});
  const work = await db.workPackage.create({data: {scopeItemId: scope.id, phaseId: phase.id, createdById: 'record-owner', steps: {create: [
    {position: 0, templateKey: 'released-step', definition: step('released-step', 'Released step', true, [{key: 'site-photo', label: 'Site photograph', kind: 'PHOTO'}])},
    {position: 1, templateKey: 'open-step', definition: step('open-step', 'Open step', true, [{key: 'pre-cover-review', label: 'Pre-cover review', kind: 'REVIEW'}])},
  ]}}});
  const [released, open] = await db.workStepInstance.findMany({where: {workPackageId: work.id}, orderBy: {position: 'asc'}});
  // Deliberately a written record without a retained file: this fixture tests the record's reading, not
  // the private-media path, and a retained file that is not on disk would fail the review check.
  const evidence = await db.executionEvidence.create({data: {stepId: released.id, requestId: randomUUID(), inputDigest: 'e'.repeat(64), requirementKey: 'site-photo', notes: 'Synthetic site photograph recorded before covering.', submittedById: 'record-owner', submittedByName: 'Travis Nunn'}});
  await db.workStepReview.create({data: {stepId: released.id, sequence: 1, requestId: randomUUID(), inputDigest: 'f'.repeat(64), evidenceDigest: 'g'.repeat(64), prerequisiteDigest: 'h'.repeat(64), outcome: 'BLOCKED', reason: 'Accepted in an earlier pass; reopened by the synthetic fixture for the record test.', reviewedById: 'record-owner', reviewedByName: 'Rick Broider'}});
  await db.jobPhoto.create({data: {jobId: job.id, url: '/api/files/photo', label: 'DURING', roomArea: 'Hall bathroom', caption: 'Synthetic project photograph', takenAt: new Date('2026-10-06T12:00:00Z')}});
  const invoice = await db.invoice.create({data: {jobId: job.id, clientProfileId: client.id, invoiceNumber: `INV-${randomUUID().slice(0, 8)}`, subtotal: '2500', total: '2500', amountPaid: '2500', balanceDue: '0', status: 'PAID'}});
  await db.payment.create({data: {invoiceId: invoice.id, clientProfileId: client.id, amount: '2500', status: 'COMPLETED', paymentDate: new Date('2026-10-01T00:00:00Z')}});
  await db.actualCost.create({data: {organizationId: org, jobId: job.id, costType: 'LABOR', description: 'Synthetic framing labour', estimatedAmount: '1000', actualAmount: '1058', varianceAmount: '-58'}});
  return {job, work, released, open, evidence, property};
}

test('the record claims only what it can point at, and names what is missing', async () => {
  const f = await fixture();
  const record = await assembleHomeRecord(db, f.job.id);
  const byKey = new Map(record.sections.map(section => [section.key, section]));

  assert.equal(byKey.get('property')!.state, 'RECORDED');
  assert.match(byKey.get('property')!.lines.join(' '), /Synthetic condition as found/);
  assert.equal(byKey.get('permits')!.state, 'NOT_RECORDED', 'an empty section says so instead of disappearing');
  assert.equal(byKey.get('selections')!.state, 'NOT_RECORDED');
  assert.equal(byKey.get('reports')!.state, 'NOT_RECORDED');
  assert.equal(byKey.get('service')!.state, 'NOT_RECORDED');
  assert.equal(byKey.get('memory')!.state, 'NOT_RECORDED', 'a house with nothing approved says nothing about it');
  assert.match(byKey.get('memory')!.summary, /Nothing has been approved about this house yet/);
  assert.match(byKey.get('service')!.summary, /No warranty term or service visit is held/);
  assert.match(byKey.get('agreement')!.lines[0], /original accepted proposal is not retained/, 'no acceptance is invented for a job that has none');

  const work = byKey.get('work')!;
  assert.equal(work.state, 'PARTIAL', 'an open hold point makes the work partial, not complete');
  assert.match(work.lines.join('\n'), /Released step - REOPENED|Released step - BLOCKED|Released step - NOT STARTED/);
  assert.match(work.lines.join('\n'), /Open step - NOT STARTED \(hold point\)/);
  assert.match(work.lines.join('\n'), /recorded by Travis Nunn on 2026-/, 'evidence names who recorded it and when');
  assert.match(work.lines.join('\n'), /Open step - NOT STARTED \(hold point\), not released/, 'an unevidenced step is reported as open');
  assert.equal(record.coverage.orderedSteps, 2);
  assert.equal(record.coverage.openSteps, 2, 'the fixture leaves both steps unaccepted, and the record says so');
  assert.equal(record.coverage.openHoldPoints, 2);
  assert.equal(record.coverage.photographs, 1);
  assert.equal(record.coverage.invoices, 1);
  assert.match(byKey.get('money')!.lines.join(' '), /Draws implied by the contract: 20% \$2000\.00, 30% \$3000\.00, 40% \$4000\.00, 10% \$1000\.00/);
  assert.match(byKey.get('closeout')!.summary, /\$1000\.00 estimated against \$1058\.00 actual - 5\.80% over/);
  assert.equal(record.coverage.sectionsNotRecorded, 5, 'permits, selections, reports, service and nothing-yet-known about the house');
  assert.ok(record.digest.length === 64);
});

test('the record keeps up with the job, and its digest changes when the record does', async () => {
  const f = await fixture();
  const first = await assembleHomeRecord(db, f.job.id);
  await db.executionEvidence.create({data: {stepId: f.open.id, requestId: randomUUID(), inputDigest: 'i'.repeat(64), requirementKey: 'pre-cover-review', notes: 'Synthetic pre-cover review recorded after the record was first assembled.', submittedById: 'record-owner', submittedByName: 'Rick Broider'}});
  const second = await assembleHomeRecord(db, f.job.id);
  assert.notEqual(first.digest, second.digest, 'adding evidence changes the record, and the digest notices');
  assert.equal(second.coverage.orderedSteps, first.coverage.orderedSteps);
  assert.match(second.sections.find(section => section.key === 'work')!.lines.join('\n'), /Synthetic pre-cover review recorded after the record was first assembled/);
});

test('the record carries what the company has learned and had approved about the house', async () => {
  const f = await fixture();
  const approved = await proposeMemory(db, 'record-owner', {kind: 'SOURCE_FACT', subjectType: 'PROPERTY', subjectId: f.property.id, subjectLabel: '1 Synthetic Lane',
    statement: 'The house has a galvanised supply and a single bathroom as built.', basis: 'Recorded from the property condition and the original scope notes.',
    sources: [{type: 'PROPERTY', id: f.property.id, label: '1 Synthetic Lane'}]});
  await reviewMemory(db, 'record-owner', approved.id, {decision: 'approve', note: 'Approved: this is what the house was like when the work started.'});
  await proposeMemory(db, 'record-owner', {kind: 'INTERPRETATION', subjectType: 'PROPERTY', subjectId: f.property.id, subjectLabel: '1 Synthetic Lane',
    statement: 'The supply is likely to be replaced on the next visit too.', basis: 'A proposal recorded to prove it stays out of the client-facing record.',
    sources: [{type: 'PROPERTY', id: f.property.id, label: '1 Synthetic Lane'}]});
  const record = await assembleHomeRecord(db, f.job.id);
  const memory = record.sections.find(section => section.key === 'memory')!;
  assert.equal(memory.state, 'RECORDED');
  assert.match(memory.lines.join('\n'), /galvanised supply and a single bathroom as built/);
  assert.match(memory.lines.join('\n'), /source fact/);
  assert.doesNotMatch(memory.lines.join('\n'), /likely to be replaced on the next visit/, 'a proposal is internal and never reaches the client record');
  assert.equal(record.coverage.sectionsNotRecorded, 4, 'the memory section counts as recorded once it holds something approved');
});

test('accepted work is reported as accepted, chain included, not step by step', async () => {
  // A step's acceptance depends on the reviews before it. Settling each step on its own reads every step
  // except the first of a package as unaccepted, which is the bug this test exists to catch.
  const f = await fixture();
  const {getOwnedPackage, packageProgress, reviewWorkStep, submitStepEvidence} = await import('../lib/work-package');
  for (let pass = 0; pass < 4; pass += 1) {
    const work = await getOwnedPackage(db, f.work.id);
    const next = packageProgress(work).find(value => value.priorReady && !value.done);
    if (!next) break;
    for (const requirement of next.definition.evidence) {
      if (next.step.evidence.some(evidence => evidence.requirementKey === requirement.key)) continue;
      await submitStepEvidence(db, 'record-owner', f.work.id, next.step.id, {requestId: randomUUID(), requirementKey: requirement.key, notes: 'Synthetic field record submitted through the application for the chain test.', sourceFileId: ''}, '.preservation');
    }
    const current = packageProgress(await getOwnedPackage(db, f.work.id)).find(value => value.step.templateKey === next.step.templateKey)!;
    await reviewWorkStep(db, 'record-owner', f.work.id, next.step.id, {requestId: randomUUID(), reviewedDigest: current.reviewDigest, outcome: 'ACCEPTED', reason: 'Synthetic acceptance of the chain test step, reviewed in order.'}, '.preservation');
  }
  const settled = packageProgress(await getOwnedPackage(db, f.work.id));
  assert.ok(settled.every(value => value.done), 'the fixture must settle the whole chain before asserting on the record');
  const record = await assembleHomeRecord(db, f.job.id);
  assert.equal(record.coverage.orderedSteps, 2);
  assert.equal(record.coverage.acceptedSteps, 2, 'both accepted steps are reported, not only the first');
  assert.equal(record.coverage.openSteps, 0);
  assert.equal(record.coverage.releasedHoldPoints, 2);
  assert.equal(record.coverage.openHoldPoints, 0);
  const work = record.sections.find(section => section.key === 'work')!;
  assert.equal(work.state, 'RECORDED', 'fully accepted work is recorded, not partial');
  assert.doesNotMatch(work.lines.join('\n'), /not released/, 'nothing is described as unreleased once the chain is accepted');
});
