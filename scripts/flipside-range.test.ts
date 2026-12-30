import test from "node:test";
import assert from "node:assert/strict";
import {planningRange} from "../lib/flipside-range";
test("measured room groups and known areas agree for every scope",()=>{
 for(const scope of ["refresh","remodel","rebuild"]){
  const measured=planningRange({scope,area:{mode:"rooms",rooms:[[20,30],[10,20]]}});
  assert.ok(measured);
  assert.equal(measured.feet,800);
  assert.deepEqual(measured,planningRange({scope,area:{mode:"total",feet:800}}));
  assert.deepEqual(Object.keys(measured).sort(),["feet","high","low","open"]);
  assert.ok(measured.high>measured.low && measured.low>0);
  assert.equal(measured.open,scope==="rebuild");
 }
});
test("invalid scope, extra fields and out-of-range inputs are rejected",()=>{
 for(const area of [{mode:"total",feet:299},{mode:"total",feet:12001},{mode:"rooms",rooms:[[150,150]]},{mode:"rooms",rooms:[]},{mode:"rooms",rooms:[[0,10]]},{mode:"total",feet:900,rate:1}]){
  assert.equal(planningRange({scope:"refresh",area}),null);
 }
 assert.equal(planningRange({scope:"other",area:{mode:"total",feet:1000}}),null);
});
