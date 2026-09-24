import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {memoryFor, proposeMemory, reviewMemory} from '../lib/memory';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_memory');
const org = 'flipside-org';
const owner = 'memory-owner';
const admin = 'memory-admin';

before(async () => {
  await db.organization.create({data: {id: org, name: 'Memory fixture'}});
  for (const [id, role, membership] of [[owner, 'OWNER', 'OWNER'], [admin, 'ADMIN', 'ADMIN']] as const) {
    await db.user.create({data: {id, email: `${id}@example.invalid`, role, organizationId: org, memberships: {create: {organizationId: org, role: membership, status: 'ACTIVE'}}}});
  }
});
after(() => db.$disconnect());

async function fixture() {
  const property = await db.property.create({data: {organizationId: org, propertyAddress: '7 Memory Lane', city: 'Austin', state: 'TX', zip: '78757', propertyType: 'SINGLE_FAMILY_HOME', currentCondition: 'Original finishes, galvanised plumbing'}});
  const job = await db.job.create({data: {organizationId: org, jobName: 'Synthetic memory job', propertyId: property.id, jobStatus: 'PUNCH_LIST', contractAmount: '10000', amountPaid: '0', balanceDue: '10000'}});
  const version = await db.workItemVersion.create({data: {organizationId: org, templateCode: `MEM-${randomUUID().slice(0, 8)}`, revision: 1, name: 'Synthetic memory work', contentDigest: 'a'.repeat(64), content: {}, adoptedById: owner}});
  const price = await db.priceSnapshot.create({data: {organizationId: org, requestId: randomUUID(), inputDigest: 'b'.repeat(64), createdById: owner, name: 'Synthetic memory price', policyVersion: 'synthetic', basis: 'Synthetic basis for the memory fixture.', inputs: {}, directCost: '6000', riskAmount: '0', riskAdjustedDirectCost: '6000', targetMarginPercent: '40', sellingPrice: '10000', grossProfit: '4000'}});
  const file = await db.fileAsset.create({data: {organizationId: org, entityType: 'JOB', entityId: job.id, fileName: 'scope.pdf', mimeType: 'application/pdf', size: 10, url: '/api/files/synthetic', storageProvider: 'private-volume', storageKey: randomUUID(), sha256: 'c'.repeat(64), uploadedByUserId: owner}});
  const scope = await db.scopeItem.create({data: {organizationId: org, jobId: job.id, requestId: randomUUID(), inputDigest: 'd'.repeat(64), sourceLineRef: 'memory line', sourceFileId: file.id, sourceSha256: file.sha256!, workItemVersionId: version.id, priceSnapshotId: price.id, amount: '10000', reviewedById: owner, content: {title: 'Synthetic memory scope'}}});
  const work = await db.workPackage.create({data: {scopeItemId: scope.id, phaseId: (await db.renovationPhase.create({data: {jobId: job.id, phaseNumber: 1, phaseName: 'Synthetic phase'}})).id, createdById: owner}});
  return {job, property, work};
}

test('nothing enters memory without a source record that exists', async () => {
  const f = await fixture();
  await assert.rejects(() => proposeMemory(db, owner, {kind: 'SOURCE_FACT', subjectType: 'PROPERTY', subjectId: f.property.id, subjectLabel: '7 Memory Lane',
    statement: 'The house had galvanised plumbing at the start of the job.', basis: 'Recorded in the property condition and the walkthrough scope notes.',
    sources: [{type: 'PROPERTY', id: 'no-such-property', label: 'Imaginary property'}]}), /does not exist in this company/,
    'a claim about a record that does not exist is refused rather than remembered');
  const record = await proposeMemory(db, admin, {kind: 'SOURCE_FACT', subjectType: 'PROPERTY', subjectId: f.property.id, subjectLabel: '7 Memory Lane',
    statement: 'The house had galvanised plumbing at the start of the job.', basis: 'Recorded in the property condition as found, dated with the walkthrough.',
    sources: [{type: 'PROPERTY', id: f.property.id, label: 'anything, the label is replaced by the record'}]});
  assert.equal(record.status, 'PROPOSED', 'a proposal is not knowledge yet');
  assert.equal((record.sources as Array<{label: string}>)[0].label, '7 Memory Lane', 'the label is taken from the record, not from the caller');
  assert.equal(await db.memoryRecord.count(), 1);
});

test('only the owner decides what the company remembers, and a rejection stays on the record', async () => {
  const f = await fixture();
  const record = await proposeMemory(db, admin, {kind: 'LESSON', subjectType: 'JOB', subjectId: f.job.id, subjectLabel: f.job.jobName,
    statement: 'Concealed water damage is worth pricing with its own risk allowance.', basis: 'The discovery changed the scope after the contract was signed.',
    sources: [{type: 'JOB', id: f.job.id, label: f.job.jobName}]});
  await assert.rejects(() => reviewMemory(db, admin, record.id, {decision: 'approve', note: 'Synthetic approval attempt by an administrator rather than the owner.'}), /current owner/);
  await assert.rejects(() => reviewMemory(db, owner, record.id, {decision: 'approve', note: 'too short'}), /review note/);
  const approved = await reviewMemory(db, owner, record.id, {decision: 'approve', note: 'Agreed: the discovery was the moment the margin moved, and it was priced deliberately.'});
  assert.equal(approved.status, 'APPROVED');
  await assert.rejects(() => reviewMemory(db, owner, record.id, {decision: 'reject', note: 'Synthetic second decision that must not overwrite the first.'}), /already been reviewed/);

  const rejected = await proposeMemory(db, admin, {kind: 'INTERPRETATION', subjectType: 'TRADE', subjectLabel: 'Synthetic trade',
    statement: 'Synthetic interpretation proposed for the review test.', basis: 'Synthetic basis recorded for the memory fixture review test.',
    sources: [{type: 'JOB', id: f.job.id, label: f.job.jobName}]});
  await reviewMemory(db, owner, rejected.id, {decision: 'reject', note: 'Rejected on review: the sample was too small to claim anything.'});
  const views = await memoryFor(db, {includeProposals: true});
  assert.equal(views.filter(view => [approved.id, rejected.id].includes(view.id)).length, 2, 'both decisions are visible in the reading');
  assert.equal(views.find(view => view.id === approved.id)!.status, 'APPROVED');
  const kept = views.find(view => view.id === rejected.id)!;
  assert.equal(kept.status, 'REJECTED', 'a rejection is kept, not deleted');
  assert.match(kept.reviewNote!, /too small/);
  assert.equal((await memoryFor(db)).length, 1, 'approved memory is what the company reads by default');
  const audit = await db.auditEvent.findMany({where: {entityType: 'MemoryRecord'}, select: {action: true}});
  assert.deepEqual(audit.map(row => row.action).sort(), ['MEMORY_APPROVED', 'MEMORY_REJECTED']);
});

test('memory that can no longer be verified says so instead of reading as knowledge', async () => {
  const f = await fixture();
  const record = await proposeMemory(db, owner, {kind: 'DERIVED_METRIC', subjectType: 'WORK_PACKAGE', subjectId: f.work.id, subjectLabel: 'memory line',
    statement: 'The ordered work for this line carries no recorded evidence yet.', basis: 'Taken from the package as it stood when this was proposed.',
    sources: [{type: 'WORK_PACKAGE', id: f.work.id, label: 'memory line'}]});
  await reviewMemory(db, owner, record.id, {decision: 'approve', note: 'Approved as a snapshot of the package at this point in the job.'});
  const fresh = await memoryFor(db, {subjectType: 'WORK_PACKAGE', subjectId: f.work.id});
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].stale, false, 'memory whose sources still stand is not stale');

  // The package moves: a step is added, which is a change to the record the memory was pinned to.
  await db.workStepInstance.create({data: {workPackageId: f.work.id, position: 0, templateKey: 'later-step', definition: {key: 'later-step', title: 'Later step',
    instructions: 'Synthetic instruction for the staleness test.', holdPoint: false, condition: null, evidence: [{key: 'later-record', label: 'Later record', kind: 'RECORD', required: true}],
    qualityRequirements: [], inspectionPoint: false, definitionOfDone: 'Synthetic definition of done for the staleness test.'}}});
  const after = await memoryFor(db, {subjectType: 'WORK_PACKAGE', subjectId: f.work.id});
  assert.equal(after[0].stale, true, 'the same memory is now visibly out of date');
  assert.equal(after[0].sources[0].stale, true, 'and it names which source moved');
});
