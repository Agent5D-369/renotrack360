import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {PrismaClient} from '@prisma/client';
import {changeScopeReview, mapApprovedChangeScope, changeLineRef} from '../lib/change-execution';
import {changeApprovalReview, changeDraftFromRequest, changeOrderDigest, decideChangeApproval, issueChangeApproval, parseRevisedDraws, readChangeApproval, saveChangeDraft} from '../lib/change-order-ledger';
import {adoptJobFinancialBaseline, jobFinanceReviewData} from '../lib/job-finance';
import {estimateProposalContentDigest, estimateProposalContentSchema} from '../lib/estimate-acceptance';
import {milestoneBillingReviewData} from '../lib/milestone-billing';
import {createPrivateAsset} from '../lib/private-media';
import {savePriceSnapshot} from '../lib/price-snapshot';
import {getOwnedPackage, scopeReviewState} from '../lib/work-package';
import {adoptWorkItem} from '../lib/work-item-version';
import {showerPilot, subfloorRepairPilot, workItemDigest} from '../lib/work-item-pilot';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_change-execution');
const root = path.resolve('.preservation', 'change-execution-test-' + randomUUID());
const actor = {id: 'change-owner', organizationId: 'flipside-org'};
const org = actor.organizationId;
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
let showerVersionId: string, repairVersionId: string;

before(async () => {
  await mkdir(root, {recursive: true});
  await db.organization.createMany({data: [{id: 'flipside-org', name: 'Change execution fixture'}, {id: 'foreign-org', name: 'Foreign fixture'}]});
  for (const [id, role, organizationId] of [[actor.id, 'OWNER', 'flipside-org'], ['change-admin', 'ADMIN', 'flipside-org'], ['foreign-owner', 'OWNER', 'foreign-org']] as const) {
    await db.user.create({data: {id, email: `${id}@example.invalid`, role, organizationId, memberships: {create: {organizationId, role, status: 'ACTIVE'}}}});
  }
  showerVersionId = (await adoptWorkItem(db, actor.id, showerPilot, workItemDigest(showerPilot))).id;
  repairVersionId = (await adoptWorkItem(db, actor.id, subfloorRepairPilot, workItemDigest(subfloorRepairPilot))).id;
});
after(() => db.$disconnect());

/** A job with a reviewed baseline, a priced draft change, and the accepted-scope document to attach. */
async function fixture() {
  const job = await db.job.create({data: {organizationId: 'flipside-org', jobName: 'Synthetic change ' + randomUUID(), contractAmount: '10000', amountPaid: '0', balanceDue: '10000', clientProfileId: null}});
  const phase = await db.renovationPhase.create({data: {jobId: job.id, phaseNumber: 2, phaseName: 'Synthetic rough-in'}});
  const file = await createPrivateAsset(db, actor, {entityType: 'JOB', entityId: job.id, file: new File(['%PDF-1.4\nSynthetic accepted change scope\n%%EOF'], 'accepted-scope.pdf', {type: 'application/pdf'})}, root);
  await adoptJobFinancialBaseline(db, actor.id, job.id, {requestId: randomUUID(), sourceFileId: file.id, reviewedDigest: (await jobFinanceReviewData(db, job.id, 'flipside-org')).digest, requiredDeposit: '2000', reviewReason: 'Synthetic full contract and receipt review only.', contractVerified: true, receiptsComplete: true}, root);
  const price = await savePriceSnapshot(db, actor.id, randomUUID(), {name: 'Synthetic repair change price', basis: 'Synthetic measured repair scope for the test only.', materials: '400', fieldLabor: '600', subcontractors: '0', ownerFieldHours: '0', ownerFieldRate: '0', projectManagementHours: '0', projectManagementRate: '0', equipment: '0', protectionCleanup: '0', permitsDesign: '0', otherDirect: '0', riskPercent: '0', targetMarginPercent: '40'});
  const request = await db.activity.create({data: {relatedJobId: job.id, activityType: 'NOTE', isOutOfScope: true, subject: 'Synthetic hidden damage', body: 'Synthetic field request describing the concealed damage found on site.'}});
  const draft = await changeDraftFromRequest(db, actor.id, request.id, job.id);
  const order = await saveChangeDraft(db, actor.id, '', draft.id, draft.updatedAt.toISOString(), {jobId: job.id, clientProfileId: '', priceSnapshotId: price.id,
    changeOrderTitle: 'Synthetic repair change', reason: 'Synthetic measured reason for the repair, priced from the measured quantities on site.', clientRequested: false,
    fieldCondition: 'Synthetic concealed condition recorded for the test.', addedCost: price.sellingPrice.toFixed(2), addedTime: 3, status: 'DRAFT', signatureApprovalNotes: 'Synthetic review note.'});
  return {job, phase, file, price, order};
}

async function approve(order: {id: string}) {
  // The digest the owner reviews is the one the review surface computes, which already includes the
  // recalculated draws this change would produce.
  const review = await changeApprovalReview(db, order.id);
  const approval = await issueChangeApproval(db, actor.id, order.id, review.digest);
  const retained = await readChangeApproval(db, approval.token!);
  await decideChangeApproval(db, approval.token!, {decision: 'approved', signerName: 'Dana Hollis', reviewedDigest: retained.snapshot.contentDigest, reviewed: true}, hash('fixture'));
  return db.changeOrder.findUniqueOrThrow({where: {id: order.id}, include: {appliedChange: true}});
}

function mapping(f: Awaited<ReturnType<typeof fixture>>, overrides: Record<string, unknown> = {}) {
  return {requestId: randomUUID(), phaseId: f.phase.id, workItemVersionId: repairVersionId, acceptedScopeFileId: f.file.id,
    reviewedDigest: '', title: 'Hall bathroom floor repair', area: 'Hall bathroom', quantity: '220', unit: 'square feet',
    inclusions: 'Measured sheathing replacement and the joist repair the recorded detail requires.', exclusions: 'The covering tile and waterproofing work, scoped separately.',
    measurementNotes: 'Measured 220 square feet opened on site, six joist ends affected and recorded with photographs.',
    installerName: 'Synthetic Installer', installerQualifications: 'Synthetic competence statement recorded for the test only.',
    authorityRequirements: 'Synthetic inspection requirement recorded for the test only.', ...overrides};
}

test('only an applied change maps its added scope, once, under the change\'s own price and template', async () => {
  const f = await fixture();
  const before = await changeScopeReview(db, f.order.id);
  assert.equal(before.ready, false, 'a draft change has nothing to map');
  assert.equal(before.mapped, null);
  const draftDigest = (await scopeReviewState(db, f.job.id)).digest;
  await assert.rejects(() => mapApprovedChangeScope(db, actor.id, f.order.id, mapping(f, {reviewedDigest: draftDigest}), root), /applied change/);

  const order = await approve(f.order);
  assert.ok(order.appliedChange);
  const review = await changeScopeReview(db, f.order.id);
  assert.equal(review.ready, true);
  assert.equal(review.contract!.toString(), '11666.67', 'the applied change moved the contract');

  const input = mapping(f, {reviewedDigest: review.digest!});
  const work = await mapApprovedChangeScope(db, actor.id, order.id, input, root);
  const owned = await getOwnedPackage(db, work.id);
  assert.deepEqual(owned.steps.map(step => step.templateKey), subfloorRepairPilot.steps.map(step => step.key), 'the ordered repair work comes from the adopted template');
  assert.equal(owned.scopeItem.sourceLineRef, changeLineRef(order.id), 'the contract line is derived from the change');
  assert.equal(owned.scopeItem.amount.toString(), order.appliedChange!.amount.toString(), 'the mapped amount is the amount the client approved');
  assert.equal(owned.scopeItem.priceSnapshotId, order.priceSnapshotId, 'the change\'s own pricing scenario bounds it');
  assert.equal((await db.job.findUniqueOrThrow({where: {id: f.job.id}})).contractAmount.toString(), '11666.67', 'mapping adds no charge of its own');

  const audit = await db.auditEvent.findFirst({where: {action: 'APPROVED_CHANGE_SCOPE_MAPPED'}, orderBy: {createdAt: 'desc'}});
  assert.equal((audit?.metadata as {changeOrderId: string}).changeOrderId, order.id);
  assert.equal((audit?.metadata as {scheduleChangedHere: boolean}).scheduleChangedHere, false, 'the mapping is not what moves the schedule');

  assert.equal((await mapApprovedChangeScope(db, actor.id, order.id, input, root)).id, work.id, 'a retry with the same request returns the same package');
  const secondRequest = mapping(f, {reviewedDigest: (await scopeReviewState(db, f.job.id)).digest});
  await assert.rejects(() => mapApprovedChangeScope(db, actor.id, order.id, secondRequest, root), /already mapped/);
  await assert.rejects(() => mapApprovedChangeScope(db, 'foreign-owner', order.id, mapping(f, {reviewedDigest: review.digest!}), root), /access denied/);
  await assert.rejects(() => mapApprovedChangeScope(db, 'change-admin', order.id, mapping(f, {reviewedDigest: review.digest!}), root), /owner/);
  assert.equal((await changeScopeReview(db, order.id)).mapped?.id, owned.scopeItem.id);
  await assert.rejects(() => db.$executeRawUnsafe('DELETE FROM "ScopeItem" WHERE id=$1', owned.scopeItem.id), /immutable/);
});

test('the mapping takes the amount and scenario from the change, never from the form', async () => {
  const f = await fixture();
  const order = await approve(f.order);
  const review = await changeScopeReview(db, f.order.id);
  const work = await mapApprovedChangeScope(db, actor.id, order.id, mapping(f, {
    reviewedDigest: review.digest!, agreedAmount: '1.00', priceSnapshotId: 'someone-elses-scenario', sourceLineRef: 'forged-line',
  }), root);
  const owned = await getOwnedPackage(db, work.id);
  assert.equal(owned.scopeItem.amount.toString(), order.appliedChange!.amount.toString());
  assert.equal(owned.scopeItem.priceSnapshotId, order.priceSnapshotId);
  assert.equal(owned.scopeItem.sourceLineRef, changeLineRef(order.id));
});

test('an approved time impact moves the remaining dated schedule, and says so when nothing was dated', async () => {
  const dated = await fixture();
  const target = new Date('2026-12-18T00:00:00Z');
  const openPhaseStart = new Date('2026-10-06T00:00:00Z');
  const closedPhaseStart = new Date('2026-09-01T00:00:00Z');
  await db.job.update({where: {id: dated.job.id}, data: {targetCompletion: target}});
  await db.renovationPhase.update({where: {id: dated.phase.id}, data: {startDate: openPhaseStart, completionDate: new Date('2026-11-30T00:00:00Z')}});
  const closed = await db.renovationPhase.create({data: {jobId: dated.job.id, phaseNumber: 1, phaseName: 'Completed first phase', status: 'COMPLETE', startDate: closedPhaseStart}});
  const undated = await db.renovationPhase.create({data: {jobId: dated.job.id, phaseNumber: 3, phaseName: 'Undated phase'}});
  await approve(dated.order);

  const shiftedJob = await db.job.findUniqueOrThrow({where: {id: dated.job.id}});
  assert.equal(shiftedJob.targetCompletion!.toISOString(), new Date(target.getTime() + 3 * 86_400_000).toISOString(), 'the job target completion moves by the approved days');
  const shiftedPhase = await db.renovationPhase.findUniqueOrThrow({where: {id: dated.phase.id}});
  assert.equal(shiftedPhase.startDate!.toISOString(), new Date(openPhaseStart.getTime() + 3 * 86_400_000).toISOString());
  assert.equal(shiftedPhase.completionDate!.toISOString(), new Date(Date.parse('2026-11-30T00:00:00Z') + 3 * 86_400_000).toISOString());
  assert.equal((await db.renovationPhase.findUniqueOrThrow({where: {id: closed.id}})).startDate!.toISOString(), closedPhaseStart.toISOString(), 'a completed phase is history and does not move');
  assert.equal((await db.renovationPhase.findUniqueOrThrow({where: {id: undated.id}})).startDate, null);
  const shift = await db.auditEvent.findFirstOrThrow({where: {action: 'CHANGE_SCHEDULE_SHIFTED', entityId: dated.job.id}});
  assert.equal((shift.metadata as {applied: boolean}).applied, true);
  assert.equal((shift.metadata as {phasesMoved: number}).phasesMoved, 1, 'only the phase with remaining work and dates moved');
  assert.equal((shift.metadata as {undated: boolean}).undated, false);
  assert.equal((await db.job.findUniqueOrThrow({where: {id: dated.job.id}})).contractAmount.toString(), '11666.67', 'the contract moved in the same transaction');

  const undatedJob = await fixture();
  await approve(undatedJob.order);
  const quiet = await db.auditEvent.findFirstOrThrow({where: {action: 'CHANGE_SCHEDULE_SHIFTED', entityId: undatedJob.job.id}});
  assert.equal((quiet.metadata as {undated: boolean}).undated, true, 'an undated job does not claim its schedule moved');
  assert.equal((quiet.metadata as {applied: boolean}).applied, false);
});

test('a stale review digest and a credit change are both refused, and an audit failure rolls the mapping back', async () => {
  const f = await fixture();
  const order = await approve(f.order);
  await assert.rejects(() => mapApprovedChangeScope(db, actor.id, order.id, mapping(f, {reviewedDigest: 'a'.repeat(64)}), root), /changed/);
  const credit = await fixture();
  const creditOrder = await saveChangeDraft(db, actor.id, '', credit.order.id, (await db.changeOrder.findUniqueOrThrow({where: {id: credit.order.id}})).updatedAt.toISOString(), {jobId: credit.job.id, clientProfileId: '', priceSnapshotId: '', changeOrderTitle: 'Synthetic credit', reason: 'Synthetic credit reducing the contract for the test only.', clientRequested: true, fieldCondition: '', addedCost: '-250.00', addedTime: 0, status: 'DRAFT', signatureApprovalNotes: ''});
  const applied = await approve(creditOrder);
  await assert.rejects(() => mapApprovedChangeScope(db, actor.id, applied.id, mapping(credit, {reviewedDigest: 'a'.repeat(64)}), root), /credit/);

  const clean = await fixture();
  const cleanOrder = await approve(clean.order);
  const cleanDigest = (await scopeReviewState(db, clean.job.id)).digest;
  await db.$executeRawUnsafe(`ALTER TABLE "AuditEvent" ADD CONSTRAINT change_execution_block CHECK (action <> 'ACCEPTED_SCOPE_MAPPED') NOT VALID`);
  try {
    await assert.rejects(() => mapApprovedChangeScope(db, actor.id, cleanOrder.id, mapping(clean, {reviewedDigest: cleanDigest}), root));
  } finally {
    await db.$executeRawUnsafe('ALTER TABLE "AuditEvent" DROP CONSTRAINT change_execution_block');
  }
  assert.equal(await db.scopeItem.count({where: {jobId: clean.job.id}}), 0, 'the scope item did not survive the failed audit');
  assert.equal(await db.auditEvent.count({where: {action: 'APPROVED_CHANGE_SCOPE_MAPPED', metadata: {path: ['changeOrderId'], equals: cleanOrder.id}}}), 0, 'the failed mapping left no audit row');

  const once = mapping(f, {reviewedDigest: (await changeScopeReview(db, order.id)).digest!});
  const work = await mapApprovedChangeScope(db, actor.id, order.id, once, root);
  assert.equal((await mapApprovedChangeScope(db, actor.id, order.id, once, root)).id, work.id, 'the same request returns the retained package');
  assert.equal(await db.auditEvent.count({where: {action: 'APPROVED_CHANGE_SCOPE_MAPPED', metadata: {path: ['changeOrderId'], equals: order.id}}}), 1, 'a recorded mapping appears exactly once, retry or not');
});

/** A converted, client-accepted proposal, so the job carries a retained payment schedule to revise. */
async function acceptedSchedule(jobId: string, total: string) {
  const client = await db.profile.create({data: {organizationId: org, profileName: 'Synthetic accepted client', profileKind: 'PERSON', profileType: 'HOMEOWNER'}});
  await db.job.update({where: {id: jobId}, data: {clientProfileId: client.id}});
  const quote = await db.quote.create({data: {organizationId: org, quoteName: `Accepted quote ${randomUUID().slice(0, 6)}`}});
  const estimate = await db.estimate.create({data: {quoteId: quote.id, estimateNumber: `EST-${randomUUID().slice(0, 8)}`, subtotal: total, total, status: 'ACCEPTED'}});
  const schedule = [
    {key: 'execution-mobilization', label: 'Mobilization', percent: '20', triggerEvent: 'Accepted contract and mobilization reviewed', clientDescription: 'Deposit.'},
    {key: 'rough-in-inspections', label: 'Rough-in inspections', percent: '30', triggerEvent: 'Rough-in inspections recorded as passed', clientDescription: 'Progress billing.'},
    {key: 'substantial-completion', label: 'Substantial completion', percent: '40', triggerEvent: 'Substantial completion reviewed', clientDescription: 'Progress billing.'},
    {key: 'final-closeout', label: 'Final closeout', percent: '10', triggerEvent: 'Final walkthrough and punch recorded', clientDescription: 'Final billing.'},
  ];
  const price = await db.priceSnapshot.create({data: {organizationId: org, requestId: randomUUID(), inputDigest: 'p'.repeat(64), createdById: actor.id, name: 'Accepted price', policyVersion: 'synthetic', basis: 'Synthetic accepted price for the billing fixture.', inputs: {}, directCost: '6000', riskAmount: '0', riskAdjustedDirectCost: '6000', targetMarginPercent: '40', sellingPrice: total, grossProfit: '4000'}});
  const file = await db.fileAsset.create({data: {organizationId: org, entityType: 'QUOTE', entityId: quote.id, fileName: 'accepted.pdf', mimeType: 'application/pdf', size: 10, url: '/api/files/synthetic', storageProvider: 'private-volume', storageKey: randomUUID(), sha256: 'q'.repeat(64), uploadedByUserId: actor.id}});
  const content = estimateProposalContentSchema.parse({scope: 'Synthetic accepted scope for the billing fixture.', exclusions: 'Synthetic exclusions for the billing fixture.', allowances: 'Synthetic allowances for the billing fixture.', schedule: 'Synthetic schedule assumptions for the fixture.', paymentSchedule: 'Synthetic payment terms for the billing fixture.', warranty: 'Synthetic warranty terms for the billing fixture.', requiredDeposit: '2000', billingMilestones: schedule,
    estimateNumber: estimate.estimateNumber, title: 'Synthetic accepted job', clientName: 'Synthetic accepted client', address: '1 Synthetic Lane', total, quoteId: quote.id, clientProfileId: client.id, propertyId: ''});
  const contentDigest = estimateProposalContentDigest(content);
  const requestId = randomUUID();
  const approval = await db.clientApproval.create({data: {estimateId: estimate.id, approvalType: 'ESTIMATE', token: randomBytes(32).toString('hex'), status: 'APPROVED', signerName: 'Dana Hollis', sentAt: new Date(), approvedAt: new Date()}});
  const snapshot = await db.estimateSnapshot.create({data: {organizationId: org, estimateId: estimate.id, requestId, inputDigest: 'r'.repeat(64), priceSnapshotId: price.id, sourceFileId: file.id, sourceSha256: file.sha256!, approvalId: approval.id, sourceDigest: 's'.repeat(64), contentDigest, content, expiresAt: new Date(Date.now() + 86400000), issuedById: actor.id}});
  const acceptance = await db.estimateAcceptance.create({data: {estimateId: estimate.id, snapshotId: snapshot.id, signerName: 'Dana Hollis', contentDigest}});
  await db.estimateConversion.create({data: {acceptanceId: acceptance.id, jobId, convertedById: actor.id}});
}

test('an approved change carries the recalculated draws, and billing follows them', async () => {
  const f = await fixture();
  await acceptedSchedule(f.job.id, '10000');
  const review = await changeApprovalReview(db, f.order.id);
  assert.ok(review.revised, 'the review computes the schedule this change would produce');
  assert.equal(review.revised!.length, 4);
  assert.deepEqual(review.revised!.map(draw => draw.percent), ['20', '30', '40', '10'], 'the client\'s percentages are unchanged');
  const revisedTotal = review.revised!.reduce((sum, draw) => sum + Number(draw.amount), 0);
  assert.equal(revisedTotal.toFixed(2), '11666.67', 'the draws total the contract the change creates');

  const order = await approve(f.order);
  const retained = order.revisedDraws as Array<{key: string; amount: string}>;
  assert.equal(retained.length, 4, 'the revision is retained on the change');
  assert.equal(retained.reduce((sum, draw) => sum + Number(draw.amount), 0).toFixed(2), '11666.67');
  const withJob = await db.changeOrder.findUniqueOrThrow({where: {id: order.id}, include: {job: true}});
  assert.notEqual(changeOrderDigest({...withJob, revisedDraws: null}), changeOrderDigest(withJob), 'the digest covers the revised schedule, so the client approved it');

  // A revision that drifted from the accepted terms is ignored rather than followed silently.
  assert.equal(parseRevisedDraws([{key: 'execution-mobilization', percent: '25', amount: '100.00'}], [{key: 'execution-mobilization', percent: '20'}]), null, 'a changed percentage is not followed');
  assert.equal(parseRevisedDraws(retained, [{key: 'execution-mobilization', percent: '20'}, {key: 'rough-in-inspections', percent: '30'}, {key: 'substantial-completion', percent: '40'}, {key: 'final-closeout', percent: '10'}])!.length, 4);

  // The payoff: the billing review bills the contract the change created, not the superseded total.
  const billing = await milestoneBillingReviewData(db, actor.id, f.job.id);
  assert.equal(billing.milestones.reduce((sum, milestone) => sum + Number(milestone.amount), 0).toFixed(2), '11666.67', 'the draws follow the revision');
  assert.equal(billing.milestones[0].amount, '2333.33');
  assert.deepEqual(billing.milestones.map(milestone => milestone.percent), ['20', '30', '40', '10'], 'the percentages the client accepted are untouched');
});

test('a plain contract line still adopts through the original path with the shower template', async () => {
  const f = await fixture();
  const {adoptScopePackage} = await import('../lib/work-package');
  const price = await savePriceSnapshot(db, actor.id, randomUUID(), {name: 'Synthetic shower line', basis: 'Synthetic measured shower scope for the test only.', materials: '600', fieldLabor: '0', subcontractors: '0', ownerFieldHours: '0', ownerFieldRate: '0', projectManagementHours: '0', projectManagementRate: '0', equipment: '0', protectionCleanup: '0', permitsDesign: '0', otherDirect: '0', riskPercent: '0', targetMarginPercent: '40'});
  const work = await adoptScopePackage(db, actor.id, f.job.id, {requestId: randomUUID(), phaseId: f.phase.id, sourceLineRef: 'Contract line 1', sourceFileId: f.file.id,
    workItemVersionId: showerVersionId, priceSnapshotId: price.id, reviewedDigest: (await scopeReviewState(db, f.job.id)).digest, agreedAmount: price.sellingPrice.toFixed(2),
    approvedScopeVerified: true, title: 'Synthetic curbed shower', area: 'Primary bath', quantity: '1', unit: 'shower',
    inclusions: 'Matched system and exact synthetic scope only.', exclusions: 'No steam installation included.',
    measurementNotes: 'Synthetic measured shower dimensions and product record.', installerName: 'Synthetic Installer',
    installerQualifications: 'Synthetic reviewer competence statement for test only.', authorityRequirements: 'Synthetic site inspection requirements; no actual approval.'}, root);
  const owned = await getOwnedPackage(db, work.id);
  assert.deepEqual(owned.steps.map(step => step.templateKey), showerPilot.steps.map(step => step.key));
});
