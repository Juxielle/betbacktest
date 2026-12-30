import { readFileSync,writeFileSync } from "node:fs";
import { archive } from "./risk-profile";
import { bucket,contextFor,type Profile,type Decision } from "../src/prediction/prudence";
import { calibrate,segment,type HistoryV2,type LossRecord } from "../src/prediction/calibration";
import { factor,marketRule } from "../src/prediction/scoreMarkets";
import type { Report } from "../src/prediction/ensemble";
import { prudentPlan } from "../engine/prudentPlan";
import { metaV2 } from "../engine/metaV2";

type Batch=ReturnType<typeof archive>[number];
function settle(batch:Batch,plan:Decision) {
  const quotes=new Map(batch.matches.flatMap((m,i)=>Object.entries(m.prices).map(([code,q])=>[q.uuid,{code,i,odds:+q.odds}] as const)));
  let cost=0,paid=0,failed=0;
  const causes=new Map<string,number>();
  for(const [i,ticket] of plan.tickets.entries()){
    const stake=Math.round(+plan.stakes[i]*100);
    const scale=20000n**BigInt(ticket.length);
    let gross=1n;
    for(const uid of ticket){
      const q=quotes.get(uid)!;
      const payout=factor(marketRule(q.code)!(...batch.scores[q.i]),q.odds);
      if(payout<1) causes.set(q.code.split("_")[0],(causes.get(q.code.split("_")[0])??0)+1);
      gross*=BigInt(Math.round(payout*20000));
    }
    const multiplier=(gross*10000n+scale/2n)/scale;
    const payout=Number((BigInt(stake)*multiplier+5000n)/10000n);
    cost+=stake;paid+=payout;
    failed+=Number(payout<stake);
  }
  return {cost,net:paid-cost,count:plan.tickets.length,failed,
    length:plan.tickets.flat().length/(plan.tickets.length||1),
    share:cost?Math.max(...plan.stakes.map(Number))*100/cost:0,
    predicted:plan.assessment?.totalLoss??0,profit:plan.assessment?.profit??0,
    causes:paid<cost?Object.fromEntries(causes):{}};
}
type Result=ReturnType<typeof settle>;
function summarize(rows:Result[]){
  let peak=100000,balance=peak,dd=0,streak=0,longest=0,spent=0,active=0,profit=0,total=0,negative=0;
  let predicted=0,expected=0,losses=0,brier=0,failed=0,count=0;
  const markets:Record<string,number>={};
  for(const row of rows){
    if(!row.cost) continue;
    active++;spent+=row.cost;balance+=row.net;
    peak=Math.max(peak,balance);dd=Math.max(dd,1-balance/peak);
    streak=row.net<0?streak+1:0;longest=Math.max(longest,streak);
    profit+=Number(row.net>0);negative+=Number(row.net<0);
    const wipe=Number(row.net===-row.cost);
    total+=wipe;predicted+=row.predicted;expected+=row.profit;brier+=(row.predicted-wipe)**2;
    losses+=Math.max(0,-row.net);failed+=row.failed;count+=row.count;
    for(const [key,n] of Object.entries(row.causes)) markets[key]=(markets[key]??0)+n;
  }
  return {active,spent,net:balance-100000,dd,longest,profit,total,negative,losses,predicted,expected,brier,count,failed,markets};
}
export function compare() {
  const read=(name:string)=>JSON.parse(readFileSync(name+".json","utf8"));
  const report:Report=read("public/model-report"),grid:Report=read("public/model-grid/2-2"),profiles:Profile[]=read("public/risk-history");
  const history:HistoryV2={batches:read("node_modules/.cache/risk/v2-batches"),losses:[]};
  const groups=report.seasons.filter(s=>s.end>="2022-01-01").flatMap(s=>archive(s.competition,s.season)
    .map((batch,i)=>({batch,i,label:s.label,id:s.competition+"_"+s.season})))
    .filter(g=>g.batch.start>="2022-01-01").sort((a,b)=>a.batch.start.localeCompare(b.batch.start));
  const rows:{key:string;start:string;end:string;v1:Result;v2:Result}[]=[];
  for(const {batch,i,label,id} of groups){
    const {matches,start,end,predictions}=batch;
    const pairs=matches.flatMap(m=>Object.entries(m.prices));
    const context=contextFor(profiles,report,start,[label],new Set(pairs.map(([c,q])=>bucket(c,+q.odds))),grid);
    const calibration=calibrate(history,start,[label],new Set(pairs.map(([c,q])=>segment(c,+q.odds))));
    const input={matches,budget:10,context,goal:"auto" as const};
    const plan=metaV2({...input,goal:"v2",context:{...context,calibration}},predictions);
    const v2=settle(batch,plan);
    if(v2.cost){
      const record:LossRecord={end,label,count:v2.count,length:v2.length,share:v2.share,
        predicted:plan.raw!.totalLoss, actual:Number(v2.net===-v2.cost),profit:plan.raw!.profit,
        won:Number(v2.net>0),roi:v2.net/v2.cost};
      history.losses.push(record);
    }
    if(start<"2025-01-01") continue;
    const v1=settle(batch,prudentPlan(input,predictions));
    rows.push({key:id+"_"+i,start,end,v1,v2});
  }
  rows.sort((a,b)=>a.end.localeCompare(b.end));
  function period(groups:typeof rows){
    const paired=groups.filter(r=>r.v1.cost&&r.v2.cost);
    return {groups:groups.length,v1:summarize(groups.map(r=>r.v1)),v2:summarize(groups.map(r=>r.v2)),
      common:paired.length,commonV1:summarize(paired.map(r=>r.v1)),commonV2:summarize(paired.map(r=>r.v2))};
  }
  const past=rows.filter(r=>r.start<="2026-12-30");
  const summary={history:period(past),first:period(past.filter(r=>r.start.startsWith("2025"))),
    last:period(past.filter(r=>r.start.startsWith("2026"))),
    future:period(rows.filter(r=>r.start>"2026-12-30"))};
  console.log(JSON.stringify(summary.history));
  const csv=["Groupe;Début;Fin;Mise V1;Net V1;Tickets V1;Tickets perdants V1;Perte totale estimée V1 (%);Mise V2;Net V2;Tickets V2;Tickets perdants V2;Perte totale estimée V2 (%)"];
  for(const r of rows) csv.push([r.key,r.start,r.end,...[r.v1,r.v2].flatMap(v=>[(v.cost/100).toFixed(2),(v.net/100).toFixed(2),v.count,v.failed,v.cost?(v.predicted*100).toFixed(2):""])].join(";").replaceAll(".",","));
  writeFileSync("public/auto-v2.csv","\uFEFF"+csv.join("\r\n"));
  writeFileSync("public/auto-v2.json",JSON.stringify(summary));
  writeFileSync("public/calibration-v2.json",JSON.stringify(history));
}
