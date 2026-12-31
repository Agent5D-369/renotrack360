import test from "node:test";
import assert from "node:assert/strict";
import {captureTrade,trades} from "../lib/flipside-trades";
import type {PrismaClient} from "@prisma/client";

test("application validation, unverified status, duplicate alert suppression",async()=>{
  const rows:any[]=[];
  let alerts=0;
  const db={profile:{createMany:async({data}:any)=>{
    if(rows.some(r=>r.dedupeKey===data[0].dedupeKey))return {count:0};
    rows.push(...data);
    return {count:1};
  }}} as unknown as PrismaClient;
  const applicant={company:"Test crew",contact:"Test name",phone:"5125550133",email:"test@example.com",trade:trades[0],area:"Austin",availability:"Within 2 weeks",crew:"2",example:"Documented a kitchen remodel with weekly photos.",website:"",consent:"yes"};
  const submit=(changes={})=>captureTrade(db,{...applicant,...changes},async()=>{alerts++});
  for(const bad of [{consent:""},{website:"bot"},{crew:"0"},{trade:"unknown"},{phone:"1"}])assert.equal(await submit(bad),false);
  assert.equal(await submit({vendorOnboardingStatus:"READY"}),true);
  assert.equal(await submit(),true);
  assert.equal(alerts,1);
  assert.equal(rows[0].vendorOnboardingStatus,"NOT_STARTED");
  assert.equal(rows[0].profileType,"VENDOR_SUBCONTRACTOR");
  assert.equal(rows[0].clientStatus,"NOT_CLIENT");
});

test("lead and relief roles have separate application paths",async()=>{
 const {fieldPage}=await import("../lib/flipside-trades");
 for(const role of ["Field superintendent","Backup field superintendent","Field superintendent (either role)"]){
  assert.ok(fieldPage[2].includes("<option>"+role+"</option>"));
 }
 assert.ok(!fieldPage[2].includes("<option>Electrical</option>"));
});
