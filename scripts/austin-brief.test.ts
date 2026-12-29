import {test} from "node:test";
import assert from "node:assert/strict";
import {market,daytime} from "../lib/austin";
import {report} from "../lib/austin-report";

const today="2026-12-29";
const date=(age:number)=>new Date(Date.parse(today)-(age+1)*86400000).toISOString().slice(0,10);
const item=(age:number,days:number,original_zip="78704")=>({issue_date:date(age),applieddate:date(age+days),original_zip});

test("complete calendar windows include weekends, exclude today and retain fractional medians",()=>{
  const rows=Array.from({length:10},(_,i)=>item(29,i));
  const m=market([...rows,item(0,-1),item(30,20),item(-1,0),item(179,2,"78703"),item(180,1)],today)!;
  assert.deepEqual(m.periods.map(p=>p.count),[1,0,0,0,1,11]);
  assert.equal(m.periods[5].median,4.5);
  assert.equal(m.periods[5].sample,10);
  assert.equal(m.city.count,13);
  assert.equal(m.areas.find(a=>a.zip==="78703")?.median,null);
  assert.equal(m.periods[4].median,null);
});
test("stale, truncated and absent records do not yield fabricated counts",()=>{
  for(const rows of [[],[item(14,3)],Array(5000).fill(item(1,1))]) assert.equal(market(rows,today),null);
  assert.match(report({market:null,checked:null,days:[]}),/figures are unavailable/);
});
test("daytime excludes past periods, distinguishes unknown precipitation from zero and escapes source text",()=>{
  const p={startTime:"2026-12-29T06:00:00-06:00",endTime:"2026-12-29T18:00:00-06:00",isDaytime:true,temperature:54,temperatureUnit:"F",shortForecast:"<script>"};
  const days=daytime([p,{...p,isDaytime:false},{...p,probabilityOfPrecipitation:{value:0}}],Date.parse(today));
  assert.deepEqual(days.map(d=>d.rain),[null,0]);
  assert.equal(daytime([p],Date.parse(p.endTime)).length,0);
  assert.match(report({market:null,checked:null,days}),/&lt;script&gt;/);
});
test("ZIP comparisons exclude the intervening months and use the prior 180-day window",()=>{
 const m=market([item(0,3),item(364,1),item(365,5),item(544,10),item(545,6),item(365,5,"78703")],today)!;
 assert.equal(m.areas[0].count,1);
 assert.equal(m.areas[0].prior,2);
});
