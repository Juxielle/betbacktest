// @vitest-environment node
import { it,expect } from "vitest";
import { prudentPlan } from "./prudentPlan";
import { contextFor,bucket,type Profile,type RiskContext } from "../src/prediction/prudence";

const matches=Array.from({length:4},(_,i)=>({
  id:"game"+i,date:"2025-01-01T13:00:00Z",home:"H"+i,away:"A"+i,
  prices:Object.fromEntries(["1","X","2","1X"].map((code,j)=>[code,{uuid:i+":"+code,odds:String([1.4,4,9,1.45][j])}])),
}));
const key=bucket("1X",1.45);
const context:RiskContext={markets:{[key]:[500,550,790]},experts:[],limit:4};
const request={matches,context,budget:10,goal:"auto" as const};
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
