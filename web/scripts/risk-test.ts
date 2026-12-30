import { readFileSync, writeFileSync } from "node:fs";
import { prudentPlan } from "../engine/prudentPlan";
import { bucket, contextFor, type Profile } from "../src/prediction/prudence";
import { marketRule, factor } from "../src/prediction/scoreMarkets";
import type { Report } from "../src/prediction/ensemble";
import { archive } from "./risk-profile";
import { randomSource } from "../engine/random";

const read = (file:string)=>JSON.parse(readFileSync("public/"+file+".json","utf8"));
const report:Report=read("model-report"), profiles: Profile[]=read("risk-history"), grid:Report=read("model-grid/2-2");
const goals = ["auto","safety","capital","positive","steady"] as const;
type Observation = {day:string;cost:number;net:number;matches:number;used:number;estimatedProfit:number;estimatedLoss:number};
function summarize(rows: Observation[]) {
  let balance=100000, peak=balance, drawdown=0, streak=0, longest=0, profitable=0, lost=0, active=0, spent=0;
  const months = new Map<string,number>();
  for (const {day,cost,net} of rows.sort((a,b)=>a.day.localeCompare(b.day))) {
    if(!cost) continue;
    if(balance<cost) break;
    active++;
    spent+=cost; balance+=net;
    peak=Math.max(peak,balance);
    drawdown=Math.max(drawdown,(peak-balance)/peak);
    streak=net<0 ? streak+1 : 0;
    longest=Math.max(longest,streak);
    profitable+=Number(net>0);
    lost+=Number(net===-cost);
    const month=day.slice(0,7);
    months.set(month,(months.get(month)??0)+net);
  }
  const net=balance-100000;
  // Block resampling is a stress scenario, not a probability forecast.
  const draw=randomSource(83);
  let ruined=0;
  for(let i=0;i<2000;i++) {
    let cash=100000;
    path: for(let j=0;j<100;j++) {
      const start=Math.floor(draw()*rows.length);
      for(let k=0;k<5;k++) {
        const row=rows[(start+k)%rows.length];
        if(cash<row.cost) { ruined++; break path; }
        cash+=row.net;
      }
    }
  }
  return {groups:rows.length,active,spent,net,profitable,lost,drawdown,longest,months:months.size,
    estimatedProfit: rows.reduce((sum,row)=>sum+row.estimatedProfit,0),
    estimatedLoss: rows.reduce((sum,row)=>sum+row.estimatedLoss,0),
    positiveMonths:[...months.values()].filter(n=>n>0).length,
    matches:rows.reduce((s,r)=>s+r.matches,0),used:rows.reduce((s,r)=>s+r.used,0), ruined};
}
export function benchmark() {
  const data = new Map(goals.map(g=>[g,[] as Observation[]]));
  for(const season of report.seasons) {
    // Later archive window. No group can contribute its own labels to a prediction.
    if(season.end < "2025-01-01") continue;
    for(const {start,end,matches,scores,predictions} of archive(season.competition,season.season)) {
      if(start < "2025-01-01") continue;
      const keys=new Set(matches.flatMap(m=>Object.entries(m.prices).map(([c,q])=>bucket(c,+q.odds))));
      const context=contextFor(profiles,report,start,[season.label],keys,grid);
      const quotes=new Map(matches.flatMap((m,i)=>Object.entries(m.prices).map(([code,q])=>
        [q.uuid,{i,code,odds:+q.odds}] as const)));
      for(const goal of goals) {
        const plan=prudentPlan({matches,budget:10,goal,context},predictions);
        let cost=0,paid=0;
        for(const [i,t] of plan.tickets.entries()) {
          const stake=Math.round(+plan.stakes[i]*100);
          cost+=stake;
          const scale=20000n**BigInt(t.length);
          const gross=t.reduce((v,id)=>{
            const q=quotes.get(id)!;
            return v*BigInt(Math.round(20000*factor(marketRule(q.code)!(...scores[q.i]),q.odds)));
          },1n);
          const multiplier=(gross*10000n+scale/2n)/scale;
          paid+=Number((BigInt(stake)*multiplier+5000n)/10000n);
        }
        data.get(goal)!.push({day:end,cost,net:paid-cost,matches:matches.length,used:plan.tickets.flat().length,
          estimatedProfit:plan.assessment?.profit ?? 0, estimatedLoss:plan.assessment?.totalLoss ?? 0});
      }
    }
  }
  const output=Object.fromEntries([...data].map(([goal,rows])=>[goal,summarize(rows)]));
  console.table(output);
  writeFileSync("public/risk-test.json",JSON.stringify(output));
}
