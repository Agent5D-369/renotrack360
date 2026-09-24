import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {PrismaClient} from '@prisma/client';
import {adoptAcceptedEstimate, estimateExecutionPlan} from '../lib/estimate-execution';
import {adoptJobFinancialBaseline, jobFinanceReviewData} from '../lib/job-finance';
import {createPrivateAsset} from '../lib/private-media';
import {savePriceSnapshot} from '../lib/price-snapshot';
import {getOwnedPackage, scopeReviewState} from '../lib/work-package';
import {adoptWorkItem} from '../lib/work-item-version';
import {showerPilot, subfloorRepairPilot, workItemDigest} from '../lib/work-item-pilot';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_estimate-execution');
const org = 'flipside-org';
const root = path.resolve('.preservation', 'estimate-execution-' + randomUUID());
const owner = 'plan-owner';

before(async () => {
  await mkdir(root, {recursive: true});
  await db.organization.create({data: {id: org, name: 'Estimate execution fixture'}});
  await db.user.create({data: {id: owner, email: `${owner}@example.invalid`, role: 'OWNER', organizationId: org, memberships: {create: {organizationId: org, role: 'OWNER', status: 'ACTIVE'}}}});
});
after(() => db.$disconnect());

/** A job whose accepted estimate has four lines, two of which the work library can actually cover. */
async function fixture() {
  const showerVersion = await adoptWorkItem(db, owner, showerPilot, workItemDigest(showerPilot));
  const repairVersion = await adoptWorkItem(db, owner, subfloorRepairPilot, workItemDigest(subfloorRepairPilot));
  const property = await db.property.create({data: {organizationId: org, propertyAddress: '4 Plan Lane', city: 'Austin', state: 'TX', zip: '78757', propertyType: 'SINGLE_FAMILY_HOME'}});
  const job = await db.job.create({data: {organizationId: org, jobName: 'Synthetic accepted estimate', propertyId: property.id, jobStatus: 'PRE_CONSTRUCTION', contractAmount: '30000', amountPaid: '0', balanceDue: '30000',
    phases: {create: [{phaseNumber: 1, phaseName: 'Demolition and preparation'}, {phaseNumber: 2, phaseName: 'Rough-in and inspections'}, {phaseNumber: 3, phaseName: 'Finishes and installation'}, {phaseNumber: 4, phaseName: 'Closeout and handover'}]}}});
  const quote = await db.quote.create({data: {organizationId: org, quoteName: 'Synthetic accepted quote'}});
  await db.job.update({where: {id: job.id}, data: {approvedQuoteId: quote.id}});
  const line = (scopeArea: string, lineItemName: string, price: number) => db.quoteLineItem.create({data: {quoteId: quote.id, scopeArea, lineItemName, unitType: 'each', quantity: 1, totalTarget: String(price), manualTotalTarget: String(price)}});
  const showerLine = await line('Shower waterproofing', 'Curbed shower waterproofing to the primary bath', 12000);
  await line('Floor sheathing and framing repair', 'Wet subfloor and floor-framing repair to the hall bath', 6000);
  await line('Roof', 'Thirty-year architectural shingle replacement', 9000);
  await line('Interior paint', 'Interior paint throughout the house', 3000);
  const file = await createPrivateAsset(db, {id: owner, organizationId: org}, {entityType: 'JOB', entityId: job.id,
    file: new File(['%PDF-1.4\nSynthetic accepted scope for the plan\n%%EOF'], 'accepted-scope.pdf', {type: 'application/pdf'})}, root);
  await adoptJobFinancialBaseline(db, owner, job.id, {requestId: randomUUID(), sourceFileId: file.id, reviewedDigest: (await jobFinanceReviewData(db, job.id, org)).digest,
    requiredDeposit: '6000', reviewReason: 'Synthetic owner review of the accepted contract before adopting its work.', contractVerified: true, receiptsComplete: true}, root);
  // Two scenarios, priced so they equal two of the agreed lines: the estimate holds two defensible lines.
  await savePriceSnapshot(db, owner, randomUUID(), {name: 'Shower waterproofing', basis: 'Synthetic retained pricing scenario for the plan fixture.',
    materials: '7200', fieldLabor: '0', subcontractors: '0', ownerFieldHours: '0', ownerFieldRate: '0', projectManagementHours: '0', projectManagementRate: '0',
    equipment: '0', protectionCleanup: '0', permitsDesign: '0', otherDirect: '0', riskPercent: '0', targetMarginPercent: '40'});
  return {job, showerLine, showerVersionId: showerVersion.id, repairVersionId: repairVersion.id, file};
}

test('the plan offers only the lines the library, the pricing and the documents can actually support', async () => {
  const f = await fixture();
  const plan = await estimateExecutionPlan(db, f.job.id);
  assert.equal(plan.lines.length, 4);
  const byArea = new Map(plan.lines.map(line => [line.scopeArea, line]));
  // The shower line matches the adopted shower definition by name; its scenario is priced to 12,000 at 40% margin.
  assert.equal(byArea.get('Shower waterproofing')!.state, 'READY');
  assert.match(byArea.get('Shower waterproofing')!.reason, /Curbed shower waterproofing/);
  // Waterproofing is placed in the finishes phase by the keyword rule, and the plan reports the phase so
  // the owner reviews it rather than trusting it.
  assert.equal(byArea.get('Shower waterproofing')!.phase, '3. Finishes and installation');
  assert.equal(byArea.get('Roof')!.state, 'NO_WORK_DEFINITION', 'a line with no adopted work definition is reported, not invented');
  assert.match(byArea.get('Roof')!.reason, /no adopted work definition matches this line/);
  // A line can be blocked by more than one thing. The state names the most fundamental gap - the library -
  // and the reason lists everything standing in the way, so nothing is hidden behind a single label.
  assert.equal(byArea.get('Interior paint')!.state, 'NO_WORK_DEFINITION');
  assert.match(byArea.get('Interior paint')!.reason, /no retained pricing scenario/);
  assert.equal(plan.readyCount, 1);
  assert.equal(plan.digest.length, 64);
  assert.match(plan.lines.find(line => line.state === 'READY')!.phase!, /Finishes/);
});

test('adopting the estimate creates ordered work only for the defensible lines, and reports the rest', async () => {
  const f = await fixture();
  const plan = await estimateExecutionPlan(db, f.job.id);
  const before = await db.scopeItem.count({where: {jobId: f.job.id}});
  await assert.rejects(() => adoptAcceptedEstimate(db, owner, f.job.id, {requestId: randomUUID(), reviewedDigest: 'a'.repeat(64), installerName: 'Mesa Tile',
    installerQualifications: 'Synthetic installer competence recorded for the plan fixture.', authorityRequirements: 'Synthetic inspection requirement for the plan fixture.', ownerReviewed: true}, root), /Reload and review the plan/);
  const result = await adoptAcceptedEstimate(db, owner, f.job.id, {requestId: randomUUID(), reviewedDigest: plan.digest, installerName: 'Mesa Tile',
    installerQualifications: 'Synthetic installer competence recorded for the plan fixture.', authorityRequirements: 'Synthetic inspection requirement for the plan fixture.', ownerReviewed: true}, root);
  assert.equal(result.adoptedPackageIds.length, 1, 'only the line the plan could defend was adopted');
  assert.equal(await db.scopeItem.count({where: {jobId: f.job.id}}), before + 1, 'nothing was created beyond the adopted line');
  const work = await getOwnedPackage(db, result.adoptedPackageIds[0]);
  assert.deepEqual(work.steps.map(step => step.templateKey), showerPilot.steps.map(step => step.key), 'the ordered work is the adopted definition, step for step');
  assert.equal(work.scopeItem.amount.toString(), '12000', 'the mapped amount is the price the client agreed');
  assert.equal(work.scopeItem.sourceLineRef, `line-${f.showerLine.id}`);
  assert.equal(work.scopeItem.content && (work.scopeItem.content as {installerName: string}).installerName, 'Mesa Tile');
  const audit = await db.auditEvent.findFirstOrThrow({where: {action: 'ACCEPTED_ESTIMATE_ADOPTED', entityId: f.job.id}});
  assert.equal((audit.metadata as {reportedGaps: number}).reportedGaps, 3, 'the audit records how many lines were left alone');

  // Running the plan again shows the adopted line as mapped and offers nothing new.
  const again = await estimateExecutionPlan(db, f.job.id);
  assert.equal(again.readyCount, 0);
  assert.equal(again.mappedCount, 1);
  assert.equal(again.lines.find(line => line.scopeArea === 'Shower waterproofing')!.state, 'ALREADY_MAPPED');
  assert.equal(again.lines.find(line => line.scopeArea === 'Roof')!.state, 'NO_WORK_DEFINITION');
  assert.equal(again.lines.find(line => line.scopeArea === 'Interior paint')!.state, 'NO_WORK_DEFINITION');
  await assert.rejects(() => adoptAcceptedEstimate(db, owner, f.job.id, {requestId: randomUUID(), reviewedDigest: again.digest, installerName: 'Mesa Tile',
    installerQualifications: 'Synthetic installer competence recorded for the plan fixture.', authorityRequirements: 'Synthetic inspection requirement for the plan fixture.', ownerReviewed: true}, root), /No line of this estimate can be adopted yet/);
});

test('an equal match is refused rather than guessed at', async () => {
  const f = await fixture();
  // A second adopted definition that matches the shower line just as well: the plan must refuse to choose.
  const twin = {...showerPilot, templateCode: `${showerPilot.templateCode}-TWIN`, name: 'Curbed shower waterproofing and tiling', edition: '2026-09-24-twin'};
  await adoptWorkItem(db, owner, twin as typeof showerPilot, workItemDigest(twin as typeof showerPilot));
  const plan = await estimateExecutionPlan(db, f.job.id);
  assert.equal(plan.lines.find(line => line.scopeArea === 'Shower waterproofing')!.state, 'AMBIGUOUS_MATCH');
  assert.match(plan.lines.find(line => line.scopeArea === 'Shower waterproofing')!.reason, /equally/);
});
