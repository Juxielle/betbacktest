// @vitest-environment node
import { it,expect } from "vitest";
import { prudentPlan, simulatePrudent } from "./prudentPlan";
import { contextFor,bucket,type Profile,type RiskContext } from "../src/prediction/prudence";
import { archivePrices } from "../src/prediction/archivePrices";

const matches=Array.from({length:4},(_,i)=>({
  id:"game"+i,date:"2025-01-01T13:00:00Z",home:"H"+i,away:"A"+i,
  prices:Object.fromEntries(["1","X","2","1X"].map((code,j)=>[code,{uuid:i+":"+code,odds:String([1.4,4,9,1.45][j])}])),
}));
const key=bucket("1X",1.45);
const context:RiskContext={markets:{[key]:[500,550,790]},experts:[],limit:4};
const request={matches,context,budget:10,goal:"auto" as const};
it.each(["auto","safety","capital","positive","steady"] as const)("only simulates rejected %s tickets on interactive screens",goal=>{
  const input={...request,goal,context:{...context,markets:{}}};
  expect(prudentPlan(input).tickets).toEqual([]);
  const example=simulatePrudent(input);
  expect(example.exploratory).toBe(true);
  expect(example.tickets.length).toBeGreaterThan(0);
  expect(example.stakes.reduce((sum,s)=>sum+Math.round(+s*100),0)).toBeLessThanOrEqual(400);
  expect(example.assessment).toBeDefined();
  expect(simulatePrudent({...request,goal})).toEqual(prudentPlan({...request,goal}));
  const manual={matches,goal,context:input.context,model:"market",risk:50,history:[],stake:1,
    rows:[{size:2,stake:1.2},{size:3,stake:2}]};
  const plan=simulatePrudent(manual);
  expect(plan.exploratory).toBe(true);
  expect(plan.tickets.map(t=>t.length)).toEqual([2,3]);
  expect(plan.stakes).toEqual(["1.20","2.00"]);
  expect(simulatePrudent({...manual,context:{...manual.context,limit:3}}).tickets).toEqual([]);
  expect(simulatePrudent({...input,context:{...input.context,limit:0}}).tickets).toEqual([]);
});
it("keeps the backtest source priority without using estimated prices",()=>{
  const quotes=[
    {provider:"Estimation BETLAB",selection:"X",odds:"3"},
    {provider:"Site · clôture",selection:"1",odds:"1.9"},
    {provider:"Site · ouverture",selection:"2",odds:"4"},
    {provider:"Market · moyenne",selection:"1",odds:"1.6"},
  ];
  expect(archivePrices(quotes)).toEqual([quotes[3],quotes[2]]);
});
it.each(["method-1","meta"])("restricts %s to eligible markets before ranking",model=>{
  // The more probable 1X outcome has no qualifying history.
  const games=matches.map(m=>({...m,prices:{...m.prices,"1":{...m.prices["1"],odds:"1.8"}}}));
  const input={matches:games,context:{...context,markets:{[bucket("1",1.8)]:[500,600,810] as [number,number,number]},
    experts:[{id:"market",weight:1},{id:"method-1",weight:1}]},
    model,history:[],goal:"positive" as const,risk:50,stake:1,count:1,size:1};
  const result=prudentPlan(input);
  expect(result.tickets).toHaveLength(1);
  expect(result.tickets[0][0]).toMatch(/:1$/);
  expect(prudentPlan({...input,size:3,count:2}).reason).toMatch(/requis 6/);
});
it("rejects missing evidence and insufficient spending limits",()=>{
  expect(prudentPlan({...request,context:{markets:{},experts:[]}}).tickets).toEqual([]);
  expect(prudentPlan({...request,context:{...context,limit:0}}).tickets).toEqual([]);
});
it("discards future evidence, including on the day of settlement",()=>{
  const profile:Profile={end:"2024-12-31",label:"Serie A",markets:context.markets,affinity:{}};
  const report={seasons:[],stakeCents:1000,size:2};
  const past=(date:string)=>contextFor([profile],report,date,["Serie A"],new Set([key]));
  expect(past("2025-01-01").markets).toEqual({});
  expect(past("2025-01-02").markets).toEqual(context.markets);
});
it.each(["auto","safety","capital","positive","steady"] as const)("limits exposure and respects unique matches for %s",goal=>{
  const plan=prudentPlan({...request,goal});
  expect(plan.tickets.length).toBeGreaterThan(0);
  expect(plan.stakes.reduce((n,s)=>n+Math.round(+s*100),0)).toBeLessThanOrEqual(goal==="capital"?200:400);
  const ids=plan.tickets.flat().map(id=>id.split(":")[0]);
  expect(new Set(ids).size).toBe(ids.length);
  expect(plan.assessment!.recovery).toBeGreaterThanOrEqual(goal==="safety"?.75:.4);
});
it("preserves requested stakes and dimensions or abstains",()=>{
  const input={matches,context,model:"market",goal:"auto" as const,risk:50,history:[],stake:2,count:2,
    rows:[{size:1,stake:1.2},{size:2,stake:2.2}]};
  const plan=prudentPlan(input);
  expect(plan.stakes).toEqual(["1.20","2.20"]);
  expect(plan.tickets.map(t=>t.length)).toEqual([1,2]);
  expect(prudentPlan({...input,context:{...context,limit:3}}).tickets).toEqual([]);
});
