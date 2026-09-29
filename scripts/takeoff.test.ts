import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {computeAreaMeasures} from '../lib/takeoff/measure';
import {buildTakeoffRollup} from '../lib/takeoff/rollup';
import {flooringWastePercent, TAKEOFF_FACTORS} from '../lib/takeoff/factors';
import {scopeItemByKey, standardCountByKey} from '../lib/takeoff/scope-library';

/**
 * The takeoff engine, held to arithmetic that can be checked by hand.
 *
 * Every assertion here is a number an estimator could work out with a tape measure and a calculator:
 * that is the point of the module. Nothing in it is allowed to invent a quantity, so the test that
 * matters most is the one where the measurement is missing.
 */
const HALL_BATH = {
  id: 'hall-bath', name: 'Hall bath', roomType: 'BATHROOM', included: true,
  lengthIn: 120, widthIn: 144, heightIn: 96,
  openings: [
    {kind: 'DOOR' as const, label: 'Door', widthIn: 36, heightIn: 84, count: 1, deduct: true},
    {kind: 'WINDOW' as const, label: 'Shower window', widthIn: 48, heightIn: 36, count: 1, deduct: true},
  ],
};

test('a measured room produces the surfaces an estimator can check with a tape measure', () => {
  const measures = computeAreaMeasures(HALL_BATH);
  assert.equal(measures.mode, 'AREA');
  assert.equal(measures.floorSqFt, 120, '10 ft x 12 ft');
  assert.equal(measures.ceilingSqFt, 120);
  assert.equal(measures.perimeterLf, 44, '2 x (10 + 12)');
  assert.equal(measures.wallHeightFt, 8);
  assert.equal(measures.grossWallSqFt, 352, '44 ft of wall at 8 ft');
  assert.equal(measures.openingSqFt, 33, 'a 3x7 door plus a 4x3 window');
  assert.equal(measures.netWallSqFt, 319, '352 minus 33');
  assert.equal(measures.baseboardLf, 41, 'the perimeter less the 3 ft door');
  assert.equal(measures.doorCount, 1);
  assert.equal(measures.windowCount, 1);
  assert.equal(measures.openingCount, 2);

  // An opening that is not deducted affects nothing: the estimator decided it does not remove wall.
  const notDeducted = computeAreaMeasures({...HALL_BATH, openings: [{kind: 'OTHER', label: 'Niche', widthIn: 24, heightIn: 24, count: 2, deduct: false}]});
  assert.equal(notDeducted.openingSqFt, 0);
  assert.equal(notDeducted.netWallSqFt, 352);
  assert.equal(notDeducted.baseboardLf, 44, 'only doors take baseboard away');

  // A wall run with no width is linear, and a room with nothing measured is honest about it.
  const fence = computeAreaMeasures({name: 'Fence', mode: 'LINEAR', lengthIn: 600, heightIn: 72});
  assert.equal(fence.mode, 'LINEAR');
  assert.equal(fence.perimeterLf, 50);
  assert.equal(fence.floorSqFt, 0);
  assert.equal(fence.grossWallSqFt, 300, '50 ft at 6 ft');
  const unmeasured = computeAreaMeasures({name: 'Garage', mode: 'UNMEASURED'});
  assert.equal(unmeasured.mode, 'UNMEASURED');
  assert.equal(unmeasured.floorSqFt, 0);
  assert.equal(unmeasured.netWallSqFt, 0);
  assert.equal(unmeasured.wallHeightFt, 8, 'the default ceiling height is used, and stated');
});

test('orderable quantities are derived from the measurements, with the basis shown', () => {
  const rollup = buildTakeoffRollup({areas: [HALL_BATH]});
  const byKey = new Map(rollup.materials.map(line => [line.key, line]));
  const f = TAKEOFF_FACTORS;
  // Wall and ceiling together: 319 + 120 = 439 sq ft, plus 10% cutting waste, at 32 sq ft a sheet.
  assert.equal(byKey.get('drywall.sheets')!.quantity, Math.ceil((439 * 1.1) / f.drywallSheetSqFt));
  assert.equal(byKey.get('drywall.sheets')!.quantity, 16);
  assert.equal(byKey.get('drywall.mud')!.quantity, 4, '16 sheets at 4 sheets a bucket');
  assert.equal(byKey.get('drywall.tape')!.quantity, 2, '16 sheets at 8 sheets a roll');
  assert.equal(byKey.get('paint.wall')!.quantity, 2, '319 sq ft at two coats over 350 sq ft a gallon');
  assert.equal(byKey.get('paint.ceiling')!.quantity, 1, '120 sq ft at two coats');
  assert.equal(byKey.get('primer')!.quantity, 2);
  assert.equal(byKey.get('framing.studs')!.quantity, 37, '44 ft at 16 in on centre (33), plus two studs at each of the two openings');
  assert.equal(byKey.get('framing.plates')!.quantity, 132, '44 ft of wall run at three plates per foot');
  for (const line of rollup.materials) {
    assert.equal(line.reviewRequired, true, `${line.key} is a planning figure and says so`);
    assert.ok(line.basis.length > 20, `${line.key} states the basis it came from`);
    assert.ok(line.factorNotes.length > 0, `${line.key} names the planning factor behind it`);
  }
  assert.equal(flooringWastePercent('TILE'), 10);
  assert.equal(rollup.totals.measuredAreaCount, 1);
  assert.equal(rollup.warnings.length, 0);
});

test('scope resolves to the measured quantity, and refuses to invent one it does not have', () => {
  const rollup = buildTakeoffRollup({
    areas: [HALL_BATH],
    counts: [{key: 'count.outlets', label: 'Outlets', unit: 'Electric, Outlet Single', category: 'Electrical', quantity: 12}],
    scope: [
      {itemKey: 'wh.flooring.tile', areaId: 'hall-bath'},
      {itemKey: 'wh.paint.interior', areaId: null},
      {itemKey: 'wh.devices.replace', areaId: null},
      {itemKey: 'wh.mold', areaId: null},
    ],
  });
  const byKey = new Map(rollup.scope.map(line => [line.itemKey, line]));
  assert.equal(byKey.get('wh.flooring.tile')!.resolved!.quantity, 120, 'the floor it can see');
  assert.equal(byKey.get('wh.flooring.tile')!.resolved!.unit, 'Sq. Ft.');
  assert.equal(byKey.get('wh.flooring.tile')!.areaName, 'Hall bath');
  assert.equal(byKey.get('wh.paint.interior')!.resolved!.quantity, 439, 'walls and ceiling across the takeoff');
  assert.equal(byKey.get('wh.devices.replace')!.resolved!.quantity, 12, 'the outlets that were counted');
  assert.equal(byKey.get('wh.devices.replace')!.resolved!.unit, 'each');
  assert.equal(byKey.get('wh.mold')!.resolved, null, 'a manually assessed item gets no invented number, and the estimator supplies it');
  assert.equal(rollup.scope.length, 4);

  // Without the count, the counted item has no quantity either - it does not quietly become zero.
  const withoutCounts = buildTakeoffRollup({areas: [HALL_BATH], scope: [{itemKey: 'wh.devices.replace', areaId: null}]});
  assert.equal(withoutCounts.scope[0].resolved, null);

  // An unknown key is a library question, not a silent skip.
  assert.equal(scopeItemByKey('wh.nothing'), null);
  assert.equal(standardCountByKey('count.nothing'), null);
  assert.equal(standardCountByKey('count.outlets')!.label, 'Outlets');
});

/**
 * The one takeoff rule that lives in the database rather than in this file.
 *
 * Accepting a proposal upserts a counted item by (takeoffId, key). The schema declares that
 * uniqueness, but the first migration shipped a plain index instead, so the first time the accept
 * action was reachable from the app it failed with "no unique or exclusion constraint matching the
 * ON CONFLICT specification" - which this suite, being pure, could not see. It can see it now: the
 * schema and the migrations must agree, and the corrective migration must not be dropped.
 */
test('the uniqueness the engine upserts against is declared in the schema and applied by a migration', () => {
  const schema = readFileSync('prisma/schema.prisma', 'utf8');
  const countModel = /model TakeoffCount \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? '';
  assert.match(countModel, /@@unique\(\[takeoffId, key\]\)/, 'TakeoffCount must declare the (takeoffId, key) uniqueness the accept action relies on');

  const migrations = readdirSync('prisma/migrations', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const sql = migrations.map((name) => readFileSync(join('prisma/migrations', name, 'migration.sql'), 'utf8')).join('\n');
  assert.match(sql, /CREATE UNIQUE INDEX "TakeoffCount_takeoffId_key_key"/, 'a migration must create the unique index the schema describes');
  assert.match(sql, /DROP INDEX IF EXISTS "TakeoffCount_takeoffId_key_idx"/, 'the corrective migration must replace the non-unique index it shipped first');
});
