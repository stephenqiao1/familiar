import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { arms, amounts, late, measure, quantile, usage } from "./scale-audit.mjs";
import { positions } from "./scale-world.mjs";
import { receipt } from "./scale-meter.mjs";

test("separate harvest rows and unambiguous player counts through fifty", () => {
  for (const n of [3,10,25,50]) {
    const bots = positions(n);
    const result = amounts(bots.map((b,i) => "Found " + (i+1) + " matching item(s) on player " + b.name).join(""));
    assert.equal(result.size,n);
    for (const [i,b] of bots.entries()) {
      assert.equal(result.get(b.name),i+1);
      assert.ok(bots.every(a => b===a || Math.abs(a.x-b.x)>=12 || Math.abs(a.z-b.z)>=16));
      assert.ok(bots.some(a => a!==b && Math.hypot(a.x-b.x,a.z-b.z)<24));
    }
  }
  assert.throws(() => amounts("Found 7 matching item(s) on player Camp01Found 8 matching item(s) on player Camp01"));
});

test("charge each lane once, price cache hits separately and retain incomplete calls", () => {
  const m = { paid:true, launch:1, models:{ fast:"f", planner:"p" } };
  const calls = [{ lane:"fast",key:"fast1",start:1 },{ lane:"planner",key:"planner1",start:3 },
    { key:"planner1", ...receipt(200,JSON.stringify({ model:"p",usage:{ prompt_tokens:100,completion_tokens:10,prompt_tokens_details:{cached_tokens:80} } })) },
    { key:"fast1", ...receipt(200,JSON.stringify({ model:"f",usage:{ input_tokens:100,output_tokens:2 } })) }];
  assert.equal(usage(calls,m).usd, .0000362);
  assert.equal(usage(calls,{ ...m, paid:false }).usd, 0);
  assert.equal(usage(calls.slice(0,3),m).missing,1);
  assert.throws(() => usage([...calls,calls[0]],m));
  assert.throws(() => usage([...calls,calls[3]],m));
  assert.throws(() => usage([{...calls[0],start:90001}],m));
  assert.throws(() => usage(Array.from({length:9},(_,i)=>({...calls[1],key:"planner"+i})),m));
});

test("measure observation sequence, food stock, first action and delayed escape separately", () => {
  const m = { launch:100, start:120, loss:300, restore:2400, threat:3000, clear:6000, end:6500, exposed:"Camp02" };
  const actor = positions(3)[1];
  const tick = (timestamp, index, skill, z, food) => ({
    timestamp, decideMs:10, action:{ skill, target:"entity:1" },
    state:{ timestamp,tick:index,data:{self:{ bestWeapon:null,position:{x:0,z},health:20,deaths:0,
      inventory:{spruce_log:8,bread:food} },nearby:{mobs:[{id:"entity:1",type:"husk",dist:2,reachable:true,hostile:true}]}}},
    regions:[{region:"hypothalamus",trace:{needs:{food_stock:{level:food?0:1}}}}]
  });
  const ticks = [tick(200,3,"idle",0,1),tick(1800,10,"idle",0,0),tick(2500,14,"idle",0,1),
    tick(3100,18,"brace",0,1),tick(3400,20,"flee",0,1),tick(4100,24,"flee",-2,1)];
  const row = measure(ticks,m,actor);
  assert.deepEqual([row.scans,row.ticks,row.lossMs,row.reliefMs,row.escaped,row.fleeMs,row.safeMs],[22,6,1500,100,0,410,1100]);
  assert.ok(!late(row.lossMs) && late(null) && late(1501));
  ticks[3].action.skill="flee";
  assert.equal(measure(ticks,m,actor).escaped,1);
  ticks[3].action.target="other";
  assert.equal(measure(ticks,m,actor).escaped,0);
  assert.equal(measure(ticks.slice(2),m,actor).lossMs,null);
  assert.equal(quantile([null,10,8],.5),9);
});

test("dispersing fifty characters changes peer visibility without changing their work lanes", () => {
  const dense=positions(50), camps=positions(50,true);
  assert.deepEqual(dense.map(b=>[b.name,b.x]),camps.map(b=>[b.name,b.x]));
  assert.equal(new Set(camps.map(b=>b.z)).size,5);
  for(const b of camps) {
    assert.equal(camps.filter(a=>a.z===b.z).length,10);
    assert.ok(camps.every(a=>a.z===b.z || Math.abs(a.z-b.z)>=96));
  }
});

// The published tables contain simple, comma-free fields (no observations).
// Verify the measured campaign offline, including arms that missed checks.
test("published scales reconcile rosters, grant counts, fees and deadlines", () => {
  function load(suffix) {
    const [keys,...rows] = readFileSync(new URL("../../../docs/population"+suffix+".csv",import.meta.url),"utf8")
      .trimEnd().split("\n").map(line=>line.split(","));
    return rows.map(row=>{
      assert.equal(row.length,keys.length);
      return Object.fromEntries(keys.map((k,i)=>[k,row[i]]));
    });
  }
  const runs=load(""), bots=load("-bots");
  const id = r=>[r.stage,r.n,r.seed,r.attempt,r.layout,r.arm].join("/");
  assert.equal(new Set(runs.map(id)).size,runs.length);
  assert.equal(runs.reduce((n,r)=>n+Number(r.n),0),bots.length);
  for (const run of runs) {
    const rows=bots.filter(b=>id(b)===id(run));
    const count=Number(run.n);
    const sum=f=>rows.reduce((n,b)=>n+Number(f(b)),0);
    assert.equal(rows.length,count);
    assert.equal(new Set(rows.map(b=>b.name)).size,count);
    assert.ok(Date.parse(run.endUTC)-Date.parse(run.launchUTC)<90000);
    assert.ok(rows.every(b=>+b.fast<=160 && +b.planner<=8 && +b.scans>=+b.ticks));
    for(const key of ["fast","planner","missing","errors","deaths","scans","ticks","idle","slow"])
      assert.equal(sum(b=>b[key]),Number(run[key]));
    assert.equal(sum(b=>b.held>=8),Number(run.atFloor));
    assert.equal(sum(b=>b.start==="7" && b.held>=8 && b.last>=8 && b.firstMs!=="" && b.work==="1"),Number(run.completed));
    assert.equal(sum(b=>!b.lossMs || !b.reliefMs || +b.lossMs>1500 || +b.reliefMs>1500),Number(run.lateFood));
    assert.equal(sum(b=>+b.gapMs>2000),Number(run.stale));
    assert.equal(sum(b=>b.health<20),Number(run.hurt));
    assert.equal(sum(b=>b.forcedStop),Number(run.forcedStops));
    assert.equal(rows.filter(b=>b.escaped!=="").length,1);
    assert.equal(rows.find(b=>b.escaped!=="").escaped,run.escaped);
    const fees=run.stage==="local" ? 0 : sum(b=>b.fastIn*.042 + b.planIn*.4 - b.cached*.3 + b.planOut*1.6)/1e6;
    assert.ok(Math.abs(fees-Number(run.usd)) < 1e-8);
    assert.ok(Number(run.mixed)<=Number(run.dispatched));
    assert.equal(Number(run.queued),0);
    assert.ok(Number(run.peakFast)<=8 && Number(run.peakPlan)<=8);
    if (run.arm!=="direct") {
      assert.ok(Number(run.messages)<=Number(run.dispatched));
      assert.ok(Number(run.dispatched)<=Number(run.grants));
    }
  }
  for(const n of [3,10,25,50]) {
    for(const arm of arms) {
      const group=runs.filter(r=>+r.n===n && r.arm===arm);
      assert.ok(group.some(r=>r.stage==="local" && r.layout==="dense"));
      const local = group.filter(r=>r.stage==="local" && r.layout==="dense" && (n!==3 || r.attempt==="2")).map(r=>+r.seed).sort();
      assert.deepEqual(local,n===50 ? [43001,43002,43003] : [43001]);
      const seeds=group.filter(r=>r.stage==="paid").map(r=>+r.seed).sort();
      if(n<50 || seeds.length) assert.deepEqual(seeds,[43001,43002,43003]);
    }
  }
});
