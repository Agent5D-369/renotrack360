import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {MIN_COMPARABLE_JOBS, recordVarianceObservation, summarizeVariance, varianceLearning} from '../lib/variance-learning';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_variance-learning');
const org = 'flipside-org';

before(async () => {
  await db.organization.create({data: {id: org, name: 'Variance fixture'}});
  for (const [id, role] of [['variance-owner', 'OWNER'], ['variance-admin', 'ADMIN']] as const) {
    await db.user.create({data: {id, email: `${id}@example.invalid`, role, organizationId: org, memberships: {create: {organizationId: org, role, status: 'ACTIVE'}}}});
  }
});
after(() => db.$disconnect());

/**
 * Eight completed jobs whose framing labour overspent by different amounts per job but exactly 5.8%
 * across the set: $80,000.00 estimated against $84,640.00 actual. The arithmetic is checkable by hand.
 */
const comparable = [[9500, 10260], [11000, 11550], [8500, 9095], [12000, 12600], [10500, 11130], [9000, 9450], [11500, 12190], [8000, 8365]] as const;

async function completedJob(index: number, workStatus: 'COMPLETE' | 'FINISHES', estimated: number, actual: number, scopeArea = 'Structural and framing') {
  const job = await db.job.create({data: {organizationId: org, jobName: `Comparable job ${index}`, jobStatus: workStatus, contractAmount: '100000', amountPaid: '100000', balanceDue: '0'}});
  const quote = await db.quote.create({data: {organizationId: org, quoteName: `Quote ${index}`}});
  const line = await db.quoteLineItem.create({data: {quoteId: quote.id, scopeArea, lineItemName: 'Framing labour', unitType: 'each', quantity: 1, totalTarget: '10000', manualTotalTarget: '10000'}});
  await db.actualCost.create({data: {organizationId: org, jobId: job.id, quoteLineItemId: line.id, costType: 'LABOR', description: 'Framing and subfloor labour', estimatedAmount: String(estimated), actualAmount: String(actual), varianceAmount: String(estimated - actual)}});
  return job;
}

test('the variance arithmetic reproduces by hand from the source jobs', async () => {
  const jobs = [];
  for (const [index, [estimated, actual]] of comparable.entries()) jobs.push(await completedJob(index + 1, 'COMPLETE', estimated, actual));

  const summary = summarizeVariance(jobs.map((job, index) => ({jobId: job.id, jobName: job.jobName, estimated: String(comparable[index][0]), actual: String(comparable[index][1])})));
  assert.equal(summary.estimatedTotal.toString(), '80000');
  assert.equal(summary.actualTotal.toString(), '84640');
  assert.equal(summary.varianceAmount.toString(), '4640');
  assert.equal(summary.variancePercent.toString(), '5.8', 'the frame\'s example figure, from the cited jobs');
  assert.equal(summary.jobCount, 8);

  const [candidate] = await varianceLearning(db, org);
  assert.equal(candidate.variancePercent.toString(), '5.8');
  assert.equal(candidate.jobCount, 8);
  assert.equal(candidate.jobs.length, 8, 'every source job is cited');
  assert.match(candidate.statement, /5\.80% over estimate across the last 8 comparable completed jobs/);
  assert.match(candidate.statement, /\$80000\.00 estimated against \$84640\.00 actual/);
  assert.deepEqual(candidate.band, {low: candidate.band.low, target: candidate.band.target, high: candidate.band.high});
  assert.equal(candidate.band.low.toString(), '104.56', 'the band starts at the best-performing job');
  assert.equal(candidate.band.target.toString(), '105.8', 'the target is the set\'s own variance');
  assert.equal(candidate.band.high.toString(), '108', 'the band ends at the worst-performing job');
});

test('a recommendation needs enough comparable completed jobs, a material variance and a component we re-baseline', async () => {
  // The set above is complete and material. A tenth job still in progress must not be counted.
  await completedJob(9, 'FINISHES', 50000, 60000);
  const [stillOne] = await varianceLearning(db, org);
  assert.equal(stillOne.jobCount, MIN_COMPARABLE_JOBS, 'incomplete jobs are excluded from the comparison');

  // A category with too few jobs is silent, and so is one that varied less than the threshold.
  await completedJob(10, 'COMPLETE', 10000, 12000, 'Flooring');
  for (let index = 11; index <= 15; index += 1) await completedJob(index, 'COMPLETE', 10000, 10000 + index, 'Roofing');
  const candidates = await varianceLearning(db, org);
  assert.deepEqual(candidates.map(candidate => candidate.category), ['Structural and framing'], 'only the supported comparison is offered');

  // Permits are not re-baselined from unit variance alone, even with eight comparable jobs.
  const permitQuote = await db.quote.create({data: {organizationId: org, quoteName: 'Permit quote'}});
  for (let index = 20; index <= 27; index += 1) {
    const job = await db.job.create({data: {organizationId: org, jobName: `Permit job ${index}`, jobStatus: 'COMPLETE', contractAmount: '1000', amountPaid: '0', balanceDue: '0'}});
    const line = await db.quoteLineItem.create({data: {quoteId: permitQuote.id, scopeArea: 'Permits', lineItemName: 'Permit', unitType: 'each', quantity: 1, totalTarget: '500', manualTotalTarget: '500'}});
    await db.actualCost.create({data: {organizationId: org, jobId: job.id, quoteLineItemId: line.id, costType: 'PERMIT', description: 'Permit fee', estimatedAmount: '500', actualAmount: '700'}});
  }
  assert.deepEqual((await varianceLearning(db, org)).map(candidate => candidate.category), ['Structural and framing']);
});

test('recording an observation retains the arithmetic and the source jobs, and changes no price', async () => {
  const before = await db.priceSnapshot.count();
  const [candidate] = await varianceLearning(db, org, {key: 'Structural and framing · LABOR'});
  await assert.rejects(() => recordVarianceObservation(db, 'variance-admin', randomUUID(), {key: candidate.key, reviewReason: 'Synthetic review reason long enough for the schema.'}), /owner/);
  await assert.rejects(() => recordVarianceObservation(db, 'variance-owner', randomUUID(), {key: 'no such key', reviewReason: 'Synthetic review reason long enough for the schema.'}), /no longer supported/);

  const request = randomUUID();
  const observation = await recordVarianceObservation(db, 'variance-owner', request, {key: candidate.key, reviewReason: 'Reviewed the eight source jobs and confirmed the arithmetic before the next whole-home estimate.'});
  assert.equal(observation.layer, 'EXPECTED_DIRECT_COST');
  assert.equal(observation.component, 'LABOR');
  const content = observation.content as Record<string, unknown>;
  assert.equal(content.sourceKind, 'FLIPSIDE_RECOMMENDATION');
  assert.match(String(content.calibrationBasis), /Comparable job 1 \(/);
  assert.match(String(content.calibrationBasis), /\$80000\.00 estimated against \$84640\.00 actual/);
  assert.match(String(content.modificationNotes), /Nothing is repriced automatically/);
  assert.equal((await recordVarianceObservation(db, 'variance-owner', request, {key: candidate.key, reviewReason: 'Reviewed the eight source jobs and confirmed the arithmetic before the next whole-home estimate.'})).id, observation.id, 'the same request is idempotent');
  assert.equal(await db.priceSnapshot.count(), before, 'recording a recommendation changes no price');
  const audit = await db.auditEvent.findFirstOrThrow({where: {action: 'COST_OBSERVATION_SAVED', entityId: observation.id}});
  assert.equal((audit.metadata as {automaticRepricing: boolean}).automaticRepricing, false);
  assert.deepEqual(await varianceLearning(db, org), [], 'a reviewed comparison stops asking for review at the same figure');
});
