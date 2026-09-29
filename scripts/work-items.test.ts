import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { showerPilot, workItemDigest, workItemSchema } from "../lib/work-item-pilot";
import { workItemLibrary } from "../lib/work-items";
import { definitionCoverScore } from "../lib/estimate-execution";
import { adoptShowerPilot } from "../lib/work-item-version";

const db = new PrismaClient({ log: [] });
const target = new URL(process.env.DATABASE_URL!);
assert.ok(["localhost", "127.0.0.1"].includes(target.hostname) && target.pathname === "/flipside_migration_work-items");
const digest = workItemDigest(showerPilot);
before(async () => {
  await db.organization.createMany({ data: [{ id: "flipside-org", name: "Flipside test" }, { id: "foreign-org", name: "Foreign test" }] });
  for (const [id, org] of [["work-owner", "flipside-org"], ["work-foreign", "foreign-org"]]) {
    await db.user.create({ data: { id, email: `${id}@example.invalid`, role: "OWNER", organizationId: org,
      memberships: { create: { organizationId: org, role: "OWNER", status: "ACTIVE" } } } });
  }
});
after(() => db.$disconnect());

test("pilot retains provenance, ordered pre-cover gates and site-specific review limits", () => {
  assert.equal(showerPilot.source.edition, "04/2026");
  assert.equal(showerPilot.source.sha256, "6c7259896f8fab7d34e54a2b4eff307a1f35c12be96e574cacad95a0f8921ea5");
  assert.match(showerPilot.reviewerPolicy, /per job/);
  const order = showerPilot.steps.map(value => value.key);
  for (const [before, after] of [["substrate", "system-install"], ["drain-plan", "drain-before"], ["pre-cover", "cure"], ["cure", "water-test"], ["water-test", "tile-release"]]) assert.ok(order.indexOf(before) < order.indexOf(after));
  for (const key of ["pre-cover", "cure", "water-test", "tile-release"]) assert.equal(showerPilot.steps.find(step => step.key === key)?.holdPoint, true);
  assert.match(showerPilot.steps.find(step => step.key === "drain-before")!.condition!, /no access from below/);
  assert.match(showerPilot.steps.find(step => step.key === "cure")!.instructions, /at least 24 hours/);
  assert.match(showerPilot.costInputs.join(" "), /no default material price or production-hour allowance/);
  assert.equal(workItemSchema.safeParse({ ...showerPilot, steps: [...showerPilot.steps, showerPilot.steps[0]] }).success, false);
  assert.notEqual(workItemDigest({ ...showerPilot, name: "Changed plan" }), digest);
});

test("audit failure rolls adoption back; stale and unauthorized requests make no version", async () => {
  await assert.rejects(() => adoptShowerPilot(db, "work-owner", "stale"), /changed/);
  await assert.rejects(() => adoptShowerPilot(db, "work-foreign", digest), /access denied/);
  await db.membership.updateMany({ where: { userId: "work-owner" }, data: { status: "DISABLED" } });
  try { await assert.rejects(() => adoptShowerPilot(db, "work-owner", digest), /access denied/); }
  finally { await db.membership.updateMany({ where: { userId: "work-owner" }, data: { status: "ACTIVE" } }); }
  await db.$executeRawUnsafe(`ALTER TABLE "AuditEvent" ADD CONSTRAINT work_test_block CHECK (action <> 'WORK_ITEM_ADOPTED') NOT VALID`);
  try { await assert.rejects(() => adoptShowerPilot(db, "work-owner", digest)); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "AuditEvent" DROP CONSTRAINT work_test_block'); }
  assert.equal(await db.workItemVersion.count(), 0);
});

test("concurrent adoption retains exactly one immutable version and audit", async () => {
  const versions = await Promise.all(Array.from({ length: 3 }, () => adoptShowerPilot(db, "work-owner", digest)));
  assert.equal(new Set(versions.map(value => value.id)).size, 1);
  const version = versions[0];
  assert.equal(version.revision, 1);
  assert.deepEqual(version.content, showerPilot);
  assert.equal(await db.auditEvent.count({ where: { entityId: version.id } }), 1);
  await assert.rejects(() => db.workItemVersion.update({ where: { id: version.id }, data: { name: "Rewritten" } }), /immutable/);
  await assert.rejects(() => db.workItemVersion.delete({ where: { id: version.id } }), /immutable/);
  // See the pricing suite: the plain form is refused by the child foreign key, the cascading form
  // is what reaches the BEFORE TRUNCATE trigger.
  await assert.rejects(() => db.$executeRawUnsafe('TRUNCATE TABLE "WorkItemVersion"'), /immutable|cannot truncate/);
  await assert.rejects(() => db.$executeRawUnsafe('TRUNCATE TABLE "WorkItemVersion" CASCADE'), /immutable/);
  assert.deepEqual(await db.workItemVersion.findUniqueOrThrow({ where: { id: version.id } }), version);
});

test("the contract refuses a work item that is missing a whole section", () => {
  // Identity, the cost model, client-facing wording, allowances and operations are required, so an item
  // cannot be adopted as a bare list of steps and later treated as complete work intelligence.
  for (const name of ["identity", "costModel", "clientDescription", "allowances", "operations"]) {
    const candidate = { ...showerPilot } as Record<string, unknown>;
    delete candidate[name];
    assert.equal(workItemSchema.safeParse(candidate).success, false, `missing ${name} must be refused`);
  }
  assert.equal(workItemSchema.safeParse(showerPilot).success, true, "the complete item stays valid");
});

test("every ordered step must say what finished means and may state what good work looks like", () => {
  for (const step of showerPilot.steps) {
    assert.ok(step.definitionOfDone.length >= 10, `${step.key} states a definition of done`);
    assert.equal(typeof step.inspectionPoint, "boolean", `${step.key} declares whether a reviewer must inspect`);
    assert.ok(Array.isArray(step.qualityRequirements), `${step.key} carries a quality list`);
  }
  const holdPoints = showerPilot.steps.filter(step => step.holdPoint);
  assert.ok(holdPoints.length >= 4, "the pilot keeps its pre-cover control points");
  assert.ok(holdPoints.every(step => step.inspectionPoint), "every hold point is an inspection point");
  assert.ok(holdPoints.every(step => step.qualityRequirements.length > 0), "hold points state what good work looks like");
});

test("the cost model carries a basis for every component and invents no numbers", () => {
  const model = showerPilot.costModel;
  for (const [name, value] of Object.entries(model)) {
    if (Array.isArray(value)) { assert.ok(value.length > 0, `${name} is populated`); continue; }
    assert.ok(String(value).length > 0, `${name} is populated`);
  }
  const text = Object.values(model).flat().join(" ");
  assert.doesNotMatch(text, /\$\d/, "no currency figure appears in the work item cost model");
  assert.match(model.basis, /no default material price/i, "the basis says where numbers come from");
  assert.match(model.productivity, /accumulated across completed jobs/i, "productivity is learned, not assumed");
});

test("operations connect the item to the rest of the job", () => {
  const operations = showerPilot.operations;
  assert.ok(operations.predecessors.length > 0 && operations.successors.length > 0, "the item sits in a sequence");
  assert.ok(operations.crewAssumptions.length > 0, "crew assumptions are stated");
  assert.ok(operations.selectionRequirements.length > 0, "selection dependencies are stated");
  assert.match(operations.tradeResponsibility, /QC reviews and releases/i, "review authority is named");
  assert.notEqual(workItemDigest({ ...showerPilot, operations: { ...operations, successors: ["Changed"] } }), workItemDigest(showerPilot), "changing operations changes the digest");
});

/**
 * The library is what an accepted estimate maps against, so a template that cannot be checked is
 * worse than no template: it would let a contract line adopt work whose source cannot be found.
 * Every entry must therefore carry a fetched source fingerprint, real page references, a hold point
 * and a defined end to each step.
 */
test("every authored planning template carries a verifiable source and a reviewable sequence", () => {
  assert.ok(workItemLibrary.length >= 4, "the library carries the authored definitions");
  assert.equal(new Set(workItemLibrary.map(item => item.templateCode)).size, workItemLibrary.length, "template codes are unique");
  for (const item of workItemLibrary) {
    assert.equal(workItemSchema.safeParse(item).success, true, `${item.templateCode} matches the contract`);
    assert.match(item.source.url, /^https:\/\//, `${item.templateCode} cites a fetchable source`);
    assert.match(item.source.sha256, /^[a-f0-9]{64}$/, `${item.templateCode} retains the source fingerprint`);
    assert.match(item.source.retrievedAt, /^\d{4}-\d{2}-\d{2}$/, `${item.templateCode} says when the source was read`);
    assert.ok(item.source.pages.length > 40, `${item.templateCode} names the pages its content came from`);
    assert.equal(new Set(item.steps.map(step => step.key)).size, item.steps.length, `${item.templateCode} step keys are unique`);
    assert.equal(new Set(item.steps.flatMap(step => step.evidence.map(entry => entry.key))).size,
      item.steps.reduce((count, step) => count + step.evidence.length, 0), `${item.templateCode} evidence keys are unique`);
    assert.ok(item.steps.some(step => step.holdPoint), `${item.templateCode} has a hold point`);
    assert.ok(item.steps.some(step => step.inspectionPoint), `${item.templateCode} has an inspection point`);
    for (const step of item.steps) {
      assert.ok(step.evidence.length > 0, `${item.templateCode}/${step.key} requires evidence`);
      assert.ok(step.qualityRequirements.length > 0, `${item.templateCode}/${step.key} says what good work looks like`);
      assert.ok(step.definitionOfDone.length >= 10, `${item.templateCode}/${step.key} says what finished means`);
    }
    const costText = Object.values(item.costModel).flat().join(" ");
    assert.doesNotMatch(costText, /\$\d/, `${item.templateCode} invents no currency figure`);
    assert.match(item.costModel.basis, /no default material price/i, `${item.templateCode} states where its numbers come from`);
  }
});

/**
 * A definition the estimate cannot recognise is a definition that changes nothing.
 *
 * The plan adopts a contract line only when the definition's own name shares two meaningful words with
 * that line, in the company's own estimating vocabulary. The library is measured against the pilot
 * job's real contract lines here, so the vocabulary has to match and the remaining gap stays a number
 * rather than a feeling: adding the next definition should fail this test until it actually covers a
 * line.
 */
test("the library covers the pilot job's contract lines in the estimate's own vocabulary", () => {
  const crestview = [
    ["Demolition and preparation", "Removal of non-structural finishes, haul-away, temporary protection"],
    ["Structural and framing", "Peninsula removed, opening trimmed and headed, hall bath reframed at the window"],
    ["Electrical", "200-amp service, full rewire, kitchen circuits, bath GFCI, recessed lighting, panel labelling"],
    ["Plumbing", "Full repipe in PEX, two bathrooms, kitchen supply and drain, water heater replacement"],
    ["Mechanical", "16 SEER split system, new accessible-attic ductwork, exterior-vented bath exhaust"],
    ["Kitchen", "Cabinets to agreed layout, quartz counters, tile backsplash, appliance setting"],
    ["Bathrooms (both)", "Substrate repair, waterproofing with pre-cover review, tile, fixtures set, glass"],
    ["Flooring", "Existing oak sanded and refinished, new tile in wet areas"],
    ["Roof", "30-year architectural shingle, ridge vent, flashing at new penetrations, haul-away"],
    ["Finishes", "Drywall, texture match, interior paint throughout, trim and hardware"],
    ["Closeout", "Punch, final clean, walkthrough, evidence package and home record"],
  ] as const;
  const matches = crestview.map(([area, lineItemName]) => {
    // The estimate carries the line's description as its client-facing text, so it appears twice.
    const lineText = `${area} ${lineItemName} ${lineItemName}`;
    const scored = workItemLibrary
      .map(item => ({ name: item.name, score: definitionCoverScore(item.name, lineText) }))
      .filter(entry => entry.score >= 2)
      .sort((left, right) => right.score - left.score);
    return { area, best: scored[0] ?? null, tied: scored.length > 1 && scored[1].score === scored[0]!.score };
  });
  assert.deepEqual(matches.filter(entry => entry.best).map(entry => entry.area),
    ["Demolition and preparation", "Structural and framing", "Electrical", "Plumbing", "Mechanical", "Kitchen", "Flooring", "Roof", "Finishes", "Closeout"],
    "every line the pilot job sells is claimed by the definition authored for it, except the one already mapped");
  assert.equal(matches.filter(entry => entry.tied).length, 0, "no line is claimed by two definitions equally");
  assert.deepEqual(matches.filter(entry => !entry.best).map(entry => entry.area), ["Bathrooms (both)"],
    "the only line without a matching definition is the one that already has ordered work");
});
