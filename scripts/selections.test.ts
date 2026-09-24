import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {LEAD_TIME_BUFFER_DAYS, selectionAllowances, selectionRisk} from '../lib/selections';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_selections');
const org = 'flipside-org';

before(async () => {
  await db.organization.create({data: {id: org, name: 'Selections fixture'}});
});
after(() => db.$disconnect());

/** The story's hall bathroom: one allowance, five choices, and a lead time that decides the deadline. */
async function fixture() {
  const job = await db.job.create({data: {organizationId: org, jobName: 'Synthetic selections job', jobStatus: 'PRE_CONSTRUCTION', contractAmount: '20000', amountPaid: '0', balanceDue: '20000', startDate: new Date('2026-10-05T00:00:00Z')}});
  const sheet = await db.selectionSheet.create({data: {jobId: job.id, sheetName: 'Hall bath', roomArea: 'Hall bathroom'}});
  const add = async (category: string, itemName: string, allowance: string, chosen: string, decisionStatus: string, leadTimeDays: number, requiredByDate: string | null, procurementStatus = 'Not ordered') =>
    db.selectionItem.create({data: {selectionSheetId: sheet.id, category, itemName, allowanceAmount: allowance, targetBudget: chosen, decisionStatus: decisionStatus as never, procurementStatus, leadTimeDays, requiredByDate: requiredByDate ? new Date(`${requiredByDate}T00:00:00Z`) : null}});
  const tile = await add('Tile', 'Bath tile', '2400', '2880', 'APPROVED', 35, '2026-09-15', 'Ordered');
  await add('Fixtures', 'Bath fixtures', '1600', '1540', 'APPROVED', 14, '2026-09-20', 'Received');
  await add('Vanity', 'Bath vanity', '1400', '1390', 'ORDERED', 21, '2026-09-22', 'Ordered');
  await add('Lighting', 'Bath lighting', '500', '470', 'APPROVED', 7, '2026-09-15', 'Installed');
  await add('Glass', 'Glass', '300', '310', 'NOT_STARTED', 21, '2026-09-25');
  return {job, sheet, tile};
}

test('a selection whose order date has passed is overdue, and the arithmetic says why', async () => {
  const f = await fixture();
  const asOf = new Date('2026-09-24T00:00:00Z');
  const risks = await selectionRisk(db, {jobId: f.job.id, asOf});
  const glass = risks.find(risk => risk.itemName === 'Glass')!;
  assert.equal(glass.state, 'OVERDUE', 'needed 25 September with a 21-day lead time and a 3-day buffer');
  assert.equal(glass.latestOrderDate, '2026-09-01');
  assert.equal(glass.needDate, '2026-09-25');
  assert.equal(glass.leadTimeDays, 21);
  assert.match(glass.detail, new RegExp(`3-day buffer.*ordered by 2026-09-01.*that date has passed`));
  assert.equal(risks.find(risk => risk.itemName === 'Bath tile')!.state, 'DECIDED', 'a decided selection is not a risk, however long its lead time');
  const undated = await db.selectionItem.create({data: {selectionSheetId: f.sheet.id, category: 'Trim', itemName: 'Bath trim', allowanceAmount: '400', targetBudget: '400', decisionStatus: 'NOT_STARTED', leadTimeDays: 10}});
  const undatedRisk = (await selectionRisk(db, {jobId: f.job.id, asOf})).find(risk => risk.itemId === undated.id)!;
  assert.equal(undatedRisk.state, 'NOT_DATED', 'no need date cannot be judged and is not treated as safe');
  assert.match(undatedRisk.detail, /That is a gap, not a pass/);
  assert.equal(LEAD_TIME_BUFFER_DAYS, 3);
  assert.equal(risks.length, 5);
});

test('the allowance roll-up is the arithmetic the client is shown', async () => {
  const f = await fixture();
  const allowances = await selectionAllowances(db, f.job.id);
  assert.equal(allowances.allowance, '6200.00', 'the five allowances the story gives the hall bathroom');
  assert.equal(allowances.chosen, '6590.00');
  assert.equal(allowances.variance, '390.00', 'the hall bathroom ran $390 over its allowance, as the story says');
  const tile = allowances.categories.find(category => category.category === 'Tile')!;
  assert.equal(tile.variance, '480.00', 'the upgrade tile is the choice that did it');
  const fixtures = allowances.categories.find(category => category.category === 'Fixtures')!;
  assert.equal(fixtures.variance, '-60.00');
  assert.equal(allowances.overBy, '490.00');
  assert.equal(allowances.underBy, '100.00');
});
