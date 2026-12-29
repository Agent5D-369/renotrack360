import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {jobReadiness} from '../lib/readiness';

const db = new PrismaClient({log: []});
const url = new URL(process.env.DATABASE_URL!);
assert.ok(url.hostname === '127.0.0.1' && url.pathname === '/flipside_migration_readiness');
const org = 'flipside-org';

before(async () => {
  await db.organization.create({data: {id: org, name: 'Readiness fixture'}});
  await db.user.create({data: {id: 'readiness-owner', email: 'readiness-owner@example.invalid', role: 'OWNER', organizationId: org, memberships: {create: {organizationId: org, role: 'OWNER', status: 'ACTIVE'}}}});
});
after(() => db.$disconnect());

/** A job with agreed lines, a reviewed contract, a deposit, and one mapped package released to start. */
async function fixture(options: {depositReceived?: number} = {}) {
  const job = await db.job.create({data: {organizationId: org, jobName: 'Synthetic readiness job', jobStatus: 'PRE_CONSTRUCTION', contractAmount: '10000', amountPaid: '0', balanceDue: '10000', startDate: new Date('2026-10-01T00:00:00Z')}});
  const quote = await db.quote.create({data: {organizationId: org, quoteName: 'Synthetic readiness quote'}});
  await db.job.update({where: {id: job.id}, data: {approvedQuoteId: quote.id}});
  for (const [area, price] of [['Bathrooms', '6000'], ['Roof', '4000']] as const) {
    await db.quoteLineItem.create({data: {quoteId: quote.id, scopeArea: area, lineItemName: `${area} work`, unitType: 'each', quantity: 1, totalTarget: price, manualTotalTarget: price}});
  }
  const version = await db.workItemVersion.create({data: {organizationId: org, templateCode: `READY-${randomUUID().slice(0, 8)}`, revision: 1, name: 'Synthetic readiness work', contentDigest: 'a'.repeat(64), content: {}, adoptedById: 'readiness-owner'}});
  const price = await db.priceSnapshot.create({data: {organizationId: org, requestId: randomUUID(), inputDigest: 'b'.repeat(64), createdById: 'readiness-owner', name: 'Synthetic readiness price', policyVersion: 'synthetic', basis: 'Synthetic basis for the readiness fixture.', inputs: {}, directCost: '3600', riskAmount: '0', riskAdjustedDirectCost: '3600', targetMarginPercent: '40', sellingPrice: '6000', grossProfit: '2400'}});
  const file = await db.fileAsset.create({data: {organizationId: org, entityType: 'JOB', entityId: job.id, fileName: 'accepted-scope.pdf', mimeType: 'application/pdf', size: 10, url: '/api/files/synthetic', storageProvider: 'private-volume', storageKey: randomUUID(), sha256: 'c'.repeat(64), uploadedByUserId: 'readiness-owner'}});
  const phase = await db.renovationPhase.create({data: {jobId: job.id, phaseNumber: 1, phaseName: 'Site prep'}});
  const scope = await db.scopeItem.create({data: {organizationId: org, jobId: job.id, requestId: randomUUID(), inputDigest: 'd'.repeat(64), sourceLineRef: "line-" + (await db.quoteLineItem.findFirstOrThrow({where:{quoteId:quote.id,scopeArea:"Bathrooms"}})).id, sourceFileId: file.id, sourceSha256: file.sha256!, workItemVersionId: version.id, priceSnapshotId: price.id, amount: '6000', reviewedById: 'readiness-owner',
    content: {title: 'Bathrooms work', area: 'Hall bath', quantity: '1', unit: 'each', inclusions: 'Synthetic inclusions recorded for the readiness fixture.', exclusions: 'Synthetic exclusions.', measurementNotes: 'Synthetic measurements recorded for the readiness fixture.', installerName: 'Crew', installerQualifications: 'Synthetic competence for the readiness fixture.', authorityRequirements: 'Synthetic authority requirement for the readiness fixture.'}}});
  const work = await db.workPackage.create({data: {scopeItemId: scope.id, phaseId: phase.id, createdById: 'readiness-owner', steps: {create: [
    {position: 0, templateKey: 'site-release', definition: {key: 'site-release', title: 'Confirm scope and responsible people', instructions: 'Synthetic instruction recorded for the readiness fixture.', holdPoint: true, condition: null,
      evidence: [{key: 'site-plan', label: 'Site plan', kind: 'RECORD', required: true}], qualityRequirements: [], inspectionPoint: true, definitionOfDone: 'Synthetic definition of done for the readiness fixture.'}},
    {position: 1, templateKey: 'substrate', definition: {key: 'substrate', title: 'Inspect preparation', instructions: 'Synthetic instruction recorded for the readiness fixture.', holdPoint: true, condition: null,
      evidence: [{key: 'substrate-record', label: 'Substrate record', kind: 'RECORD', required: true}], qualityRequirements: [], inspectionPoint: true, definitionOfDone: 'Synthetic definition of done for the readiness fixture.'}},
  ]}}});
  const [released] = await db.workStepInstance.findMany({where: {workPackageId: work.id}, orderBy: {position: 'asc'}});
  await db.executionEvidence.create({data: {stepId: released.id, requestId: randomUUID(), inputDigest: 'e'.repeat(64), requirementKey: 'site-plan', notes: 'Synthetic site plan recorded for the readiness fixture.', submittedById: 'readiness-owner', submittedByName: 'Crew'}});
  // The release is settled through the application's own rule so the chain reads as accepted.
  const {getOwnedPackage, packageProgress, reviewWorkStep} = await import('../lib/work-package');
  const current = packageProgress(await getOwnedPackage(db, work.id))[0];
  await reviewWorkStep(db, 'readiness-owner', work.id, released.id, {requestId: randomUUID(), reviewedDigest: current.reviewDigest, outcome: 'ACCEPTED', reason: 'Synthetic release recorded for the readiness fixture.'}, '.preservation');

  // The reviewed contract and deposit condition.
  await db.jobFinancialBaseline.create({data: {organizationId: org, jobId: job.id, requestId: randomUUID(), inputDigest: 'f'.repeat(64), sourceFileId: file.id, sourceSha256: file.sha256!,
    contractAmount: '10000', reviewedPaidAmount: '0', requiredDeposit: '2000', legacyApprovedChanges: [], before: {}, reviewReason: 'Synthetic owner review recorded for the readiness fixture.', reviewedById: 'readiness-owner'}});
  if (options.depositReceived) {
    const invoice = await db.invoice.create({data: {jobId: job.id, invoiceNumber: `INV-${randomUUID().slice(0, 6)}`, subtotal: String(options.depositReceived), total: String(options.depositReceived), amountPaid: String(options.depositReceived), balanceDue: '0', status: 'PAID'}});
    await db.payment.create({data: {invoiceId: invoice.id, amount: String(options.depositReceived), status: 'COMPLETED', paymentDate: new Date('2026-09-28T00:00:00Z')}});
  }
  return {job, work};
}

test('readiness is proven from records, and an unrecorded item is never treated as ready', async () => {
  const f = await fixture();
  const readiness = await jobReadiness(db, f.job.id);
  const byKey = new Map(readiness.items.map(item => [item.key, item]));
  assert.equal(byKey.get('contract')!.state, 'BLOCKED', 'a documented deposit that has not been received blocks the start');
  assert.match(byKey.get('contract')!.detail, /2000\.00 and 0\.00 has been received/);
  assert.equal(byKey.get('scope')!.state, 'BLOCKED', 'partial mapping cannot clear the start');
  assert.match(byKey.get('scope')!.detail, /1 of 2 agreed contract lines/);
  assert.equal(byKey.get('permits')!.state, 'NOT_RECORDED', 'no permit record is reported as unrecorded, not as ready');
  assert.equal(byKey.get('trades')!.state, 'NOT_RECORDED');
  assert.match(byKey.get('trades')!.detail, /Confirm availability/);
  assert.equal(byKey.get('release')!.state, 'READY');
  assert.equal(readiness.canStart, false);
  assert.ok(readiness.score.percentReady < 100);
  assert.ok(readiness.blockers.some(blocker => /deposit/.test(blocker)));
});

test('a permit that is not approved blocks a start that money has already allowed', async () => {
  const f = await fixture({depositReceived: 2000});
  const before = await jobReadiness(db, f.job.id);
  assert.equal(before.items.find(item => item.key === 'contract')!.state, 'READY', 'the documented deposit was received');

  await db.permitRecord.create({data: {jobId: f.job.id, permitName: 'Electrical permit', jurisdiction: 'City of Austin', status: 'SUBMITTED'}});
  const withPermit = await jobReadiness(db, f.job.id);
  const permits = withPermit.items.find(item => item.key === 'permits')!;
  assert.equal(permits.state, 'BLOCKED');
  assert.match(permits.detail, /Electrical permit \(submitted\)/);
  await db.permitRecord.updateMany({where: {jobId: f.job.id}, data: {status: 'APPROVED'}});
  assert.equal((await jobReadiness(db, f.job.id)).items.find(item => item.key === 'permits')!.state, 'READY', 'an approved permit stops blocking');

  // A selection needed before the start, undecided, is a blocker too - and it clears when decided.
  const sheet = await db.selectionSheet.create({data: {jobId: f.job.id, sheetName: 'Hall bath'}});
  const item = await db.selectionItem.create({data: {selectionSheetId: sheet.id, category: 'Tile', itemName: 'Bath tile', requiredByDate: new Date('2026-09-25T00:00:00Z'), decisionStatus: 'OPTIONS_SENT', procurementStatus: 'Not ordered'}});
  const gated = await jobReadiness(db, f.job.id);
  assert.equal(gated.items.find(entry => entry.key === 'selections')!.state, 'BLOCKED');
  assert.match(gated.items.find(entry => entry.key === 'procurement')!.detail, /not yet on site/);
  await db.selectionItem.update({where: {id: item.id}, data: {decisionStatus: 'APPROVED', procurementStatus: 'Installed'}});
  const decided = await jobReadiness(db, f.job.id);
  assert.equal(decided.items.find(entry => entry.key === 'selections')!.state, 'READY');
  assert.equal(decided.items.find(entry => entry.key === 'procurement')!.state, 'READY');
  assert.equal(decided.canStart, false, 'trades are still unrecorded, so the start is not proven');
  assert.deepEqual(decided.items.filter(entry => entry.state === 'NOT_RECORDED').map(entry => entry.key), ['trades']);
});

import { supplierHistory, materialReady, recordMilestone } from "../lib/procurement";

test("procurement retains evidence and blocks the start until inspection", async () => {
  const { job } = await fixture();
  const sheet = await db.selectionSheet.create({data: {jobId: job.id, sheetName: "Kitchen"}});
  const item = await db.selectionItem.create({data: {selectionSheetId: sheet.id, category: "Tile", itemName: "Floor", selectedVendor:"Test Tile"}});
  const where = {id: item.id};
  const read = () => db.selectionItem.findUniqueOrThrow({where});
  const state = async () => (await jobReadiness(db, job.id)).items.find(i => i.key === "procurement")!.state;
  const advance = async (next: string, actor = "readiness-owner", ref = "PO 123") =>
    recordMilestone(db, actor, item.id, (await read()).updatedAt.toISOString(), next, ref);
  assert.equal(await advance("Price verified"), false);
  await db.selectionItem.update({where, data: {decisionStatus: "APPROVED", changeOrderNeeded: true}});
  assert.equal(await advance("Price verified"), false);
  const approved = await db.selectionItem.update({where, data: {changeOrderNeeded: false}});
  for (const procurementStatus of ["not received", "Received", "unknown", "partially installed", ""]) {
    assert.equal(materialReady({...approved, procurementStatus}), false);
  }
  assert.equal(await advance("Ordered"), false);
  assert.equal(await advance("Price verified", "unknown"), false);
  assert.equal(await advance("Price verified", "readiness-owner", " "), false);
  await db.organization.create({data: {id: "outside-org", name: "Outside"}});
  const outside = await db.job.create({data: {organizationId: "outside-org", jobName: "Outside job"}});
  const foreignSheet = await db.selectionSheet.create({data: {jobId: outside.id, sheetName: "Outside sheet"}});
  const foreign = await db.selectionItem.create({data: {selectionSheetId: foreignSheet.id, category: "Tile", itemName: "Outside", decisionStatus: "APPROVED"}});
  assert.equal(await recordMilestone(db, "readiness-owner", foreign.id, foreign.updatedAt.toISOString(), "Price verified", "Quote 123"), false);
  await assert.rejects(jobReadiness(db, outside.id, org), /Job not found/);
  const revision = approved.updatedAt.toISOString();
  const submit = () => recordMilestone(db, "readiness-owner", item.id, revision, "Price verified", "Quote 123");
  assert.deepEqual((await Promise.all([submit(), submit()])).sort(), [false, true]);
  assert.equal(await recordMilestone(db, "readiness-owner", item.id, revision, "Ordered", "PO 123"), false);
  for (const step of ["Ordered", "Vendor confirmed", "In transit", "Delivered", "Receiving issue", "Delivered"]) {
    assert.equal(await advance(step), true);
    assert.equal(await state(), "BLOCKED");
  }
  for (const step of ["Inspected", "Staged", "Installed", "Complete"]) {
    assert.equal(await advance(step), true);
    assert.equal(await state(), "READY");
  }
  const events = await db.auditEvent.findMany({where: {entityId: item.id}, orderBy: {createdAt: "asc"}});
  assert.equal(events.length, 11);
  await db.selectionItem.update({where,data:{selectedVendor:"Changed supplier"}});
  await db.vendorQuote.create({data:{organizationId:org,vendorName:"test  Tile",quotedAmount:"456",expiresAt:new Date("2020-01-01")}});
  await db.vendorQuote.create({data:{organizationId:"outside-org",vendorName:"Outside",quotedAmount:"999"}});
  const history = await supplierHistory(db,org);
  assert.equal(history.rows.length,1);
  const [supplier] = history.rows;
  assert.equal(supplier.orders,1);
  assert.equal(supplier.delivered,1);
  assert.equal(supplier.issues,1);
  assert.equal(supplier.quotes[0].expiry,"Expired");
  assert.equal(supplier.quotes[0].quotedAmount.toFixed(2),"456.00");
  assert.equal(events[0].actorUserId, "readiness-owner");
  assert.equal((events[0].metadata as {evidence:string}).evidence, "Quote 123");
});

import { recordTrade } from "../lib/trades";
import { permitAction } from "../lib/permits";

test("trade confirmation is scoped, race safe, revocable and date specific", async () => {
  const {job} = await fixture();
  const report = () => jobReadiness(db, job.id);
  const [t] = (await report()).trades;
  const save = (revision: number, confirm = true, id = job.id, actor = "readiness-owner") =>
    recordTrade(db, actor, id, t.id, revision, t.start, t.digest, confirm, "Call log 172");
  assert.equal(await save(0,true,"other"), false);
  assert.equal(await save(0,true,job.id,"unknown"), false);
  assert.deepEqual((await Promise.all([save(0),save(0)])).sort(), [false,true]);
  assert.equal((await report()).items.find(i=>i.key==="trades")!.state,"READY");
  assert.equal(await save(1,false),true);
  assert.equal((await report()).trades[0].confirmed,false);
  assert.equal(await save(2),true);
  await db.job.update({where:{id:job.id},data:{startDate:new Date("2027-03-01")}});
  assert.equal((await report()).trades[0].confirmed,false);
  assert.equal(await save(3),false);
  assert.equal(await db.auditEvent.count({where:{entityId:t.id,action:"TRADE_AVAILABILITY"}}),3);
});

test("permit review requires evidence, number and inspection date, with reinspection after failure", async () => {
  const {job} = await fixture();
  const read = () => db.permitRecord.findFirst({where:{jobId:job.id}});
  const save = async (next:string, number="", date="", evidence="Authority record 123") => {
    const p = await read();
    return permitAction(db,"readiness-owner",job.id,{id:p?.id??"",revision:p?.updatedAt.toISOString()??"",
      name:"Electrical",jurisdiction:"Austin",next,number,date,evidence});
  };
  assert.equal(await save("NEEDS_REVIEW","","",""),false);
  for (const step of ["NEEDS_REVIEW","DRAFTING","SUBMITTED"]) assert.equal(await save(step),true);
  assert.equal(await save("APPROVED"),false);
  assert.equal(await save("APPROVED","A123"),true);
  assert.equal(await save("INSPECTION_SCHEDULED"),false);
  assert.equal(await save("INSPECTION_SCHEDULED","","2026-10-02"),true);
  assert.equal(await save("FAILED"),true);
  assert.equal(await save("PASSED"),false);
  assert.equal((await jobReadiness(db,job.id)).items.find(i=>i.key==="permits")!.state,"BLOCKED");
  assert.equal(await save("INSPECTION_SCHEDULED","","2026-10-05"),true);
  assert.equal(await save("PASSED"),true);
  assert.equal(await save("CLOSED"),true);
  assert.equal(await db.auditEvent.count({where:{entityId:(await read())!.id}}),9);
});

import { captureInquiry } from "../lib/inquiry";
test("website captures qualified owner contact once and rejects malformed or automated submissions", async () => {
  const input = {name:"Test Owner", role:"Remote owner", project:"Whole-home renovation", phone:"",
    email:"test@example.invalid", zip:"78703", budget:"$100,000 to $149,999", timing:"Within 90 days",
    details:"Test home and kitchen", website:""};
  const source = "Flipside Austin website";
  assert.equal(await captureInquiry(db,{...input,website:"bot"},source),false);
  assert.equal(await captureInquiry(db,{...input,zip:"invalid"},source),false);
  const alerts:string[] = [];
  const submit = () => captureInquiry(db,input,source,async id => { alerts.push(id); });
  assert.deepEqual(await Promise.all([submit(), submit()]),[true,true]);
  assert.equal(await submit(),true);
  assert.equal(alerts.length,1);
  const rows = await db.lead.findMany({where:{source}});
  assert.equal(rows.length,1);
  assert.equal(rows[0].organizationId,org);
  assert.match(rows[0].notes!,/test@example.invalid/);
});
