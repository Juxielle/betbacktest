// @vitest-environment node
import { expect,it } from "vitest";
import { adjustOffer,correctRisk,metaV2,simulateV2 } from "./metaV2";
import { calibrate,segment,type Calibration,type LossRecord } from "../src/prediction/calibration";
import { scoreMarkets } from "../src/prediction/scoreMarkets";

const matches=Array.from({length:6},(_,i)=>({
  id:"game"+i,date:"2025-01-01T13:00:00Z",home:"H"+i,away:"A"+i,
  prices:Object.fromEntries(["1","X","2","1X"].map((code,j)=>[code,{uuid:i+":"+code,odds:String([1.4,4,9,1.45][j])}])),
}));
const key=segment("1X",1.45);
const calibration:Calibration={bins:{[key]:[500,0,0,0,600,850]},losses:[],labels:["A"]};
const context={calibration,experts:[],markets:{},limit:5};
const request={matches,context,budget:10,goal:"v2" as const};
it("simulates rejected nine-match selections without changing strict V2 or session limits",()=>{
  const games=Array.from({length:9},(_,i)=>({...matches[0],id:"fixture"+i,
    prices:Object.fromEntries(["1","X","2"].map((code,j)=>[code,{uuid:i+":"+code,odds:String([1.4,4,9][j])}]))}));
  const input={...request,matches:games,context:{...context,calibration:{...calibration,bins:{}}}};
  expect(metaV2(input).tickets).toEqual([]);
  const example=simulateV2(input);
  expect(example.exploratory).toBe(true);
  expect(example.tickets.length).toBeGreaterThan(0);
  expect(example.stakes.reduce((s,a)=>s+Math.round(+a*100),0)).toBeLessThanOrEqual(500);
  expect(simulateV2({...input,context:{...input.context,limit:0}}).tickets).toEqual([]);
  const manual={model:"meta",history:[],risk:50,goal:"v2" as const,matches:games,context:input.context,
    stake:2,count:2,size:5};
  const plan=simulateV2(manual);
  expect(plan.stakes).toEqual(["2.00","2.00"]);
  expect(plan.tickets.map(t=>new Set(t.map(id=>id.split(":")[0])).size)).toEqual([5,5]);
  expect(simulateV2({...manual,stake:3}).tickets).toEqual([]);
  expect(simulateV2(request)).toEqual(metaV2(request));
});
it("explains the first filter that leaves no eligible bets",()=>{
  function diagnose(code:string,odds:number){
    const bins=code ? {[segment(code,odds)]:[500,0,0,0,500,500] as [number,number,number,number,number,number]} : {};
    const plan=metaV2({...request,context:{...context,calibration:{...calibration,bins}}});
    expect(plan.tickets).toEqual([]);
    return plan.reason;
  }
  expect(diagnose("",0)).toContain("Historique insuffisant");
  expect(diagnose("X",4)).toContain("n’atteint 40 %");
  expect(diagnose("1",1.4)).toContain("Aucun rendement ajusté positif");
});
const missed:LossRecord={end:"2024-12-31",label:"A",count:2,length:1,share:.5,predicted:.01,actual:1,profit:.7,won:0,roi:-1};

it("does not train on concurrent or future groups",()=>{
  const history={batches:[{end:missed.end,label:"A",bins:calibration.bins}],losses:[missed]};
  const before=calibrate(history,"2025-01-01",["A"],new Set([key]));
  expect(before.bins).toEqual({});
  expect(before.losses).toEqual([]);
  const after=calibrate(history,"2025-01-02",["A"],new Set([key]));
  expect(after.losses).toHaveLength(1);
  expect(after.bins[key][0]).toBeGreaterThan(490);
  expect(segment("AH_HOME_-3",2)).not.toEqual(segment("AH_AWAY_3",2));
});
it("adjusts score mass and penalizes past underestimation of risk",()=>{
  const q=scoreMarkets(matches[0]).find(o=>o.code==="1X")!;
  const adj=adjustOffer(q,{...calibration,bins:{[key]:[500,25,-25,-36,600,850]}})!;
  expect(adj.offer.scores.reduce((s,o)=>s+o.mass,0)).toBeCloseTo(1,10);
  expect(adj.offer.probability).toBeLessThan(q.probability);
  const raw={totalLoss:.01,profit:.7,recovery:.75,volatility:.3};
  const corrected=correctRisk(raw,{...calibration,losses:[missed,missed]},2,1,.5);
  expect(corrected.totalLoss).toBeGreaterThan(.05);
  expect(corrected.profit).toBeLessThan(raw.profit);
});
it("respects both ceilings, distinct fixtures and market data",()=>{
  const plan=metaV2(request);
  expect(plan.tickets.length).toBeGreaterThan(1);
  expect(plan.assessment!.totalLoss).toBeLessThanOrEqual(.05);
  expect(plan.stakes.reduce((s,a)=>s+Math.round(+a*100),0)).toBeLessThanOrEqual(500);
  const ids=plan.tickets.flat();
  expect(new Set(ids.map(id=>id.split(":")[0])).size).toBe(ids.length);
  expect(ids.every(id=>id.endsWith(":1X"))).toBe(true);
  expect(metaV2({...request,budget:.01}).tickets).toEqual([]);
  expect(metaV2({...request,context:{...context,calibration:undefined}}).tickets).toEqual([]);
});
it("keeps supplied dimensions, stakes and abstains when infeasible",()=>{
  const manual={model:"meta",history:[],risk:50,goal:"v2" as const,matches,context,stake:1,
    rows:[{size:1,stake:1.2},{size:1,stake:1.3}]};
  expect(metaV2(manual).stakes).toEqual(["1.20","1.30"]);
  expect(metaV2({...manual,context:{...context,limit:2}}).tickets).toEqual([]);
  expect(metaV2({...manual,rows:[{size:6,stake:1},{size:1,stake:1}]}).tickets).toEqual([]);
});
