import { readFileSync,writeFileSync } from "node:fs";
import type { Report } from "../src/prediction/ensemble";
import { archive } from "./risk-profile";
import { scoreMarkets, marketRule, factor } from "../src/prediction/scoreMarkets";
import { segment,type BatchProfile,type Residuals } from "../src/prediction/calibration";

export function prepare(){
  const report:Report=JSON.parse(readFileSync("public/model-report.json","utf8"));
  const batches:BatchProfile[]=[];
  for(const season of report.seasons) {
    for(const {end,matches,scores} of archive(season.competition,season.season)) {
      const bins:Record<string,Residuals>={};
      for(const [index,game] of matches.entries()) {
        const rows:Record<string,Residuals>={};
        for(const q of scoreMarkets(game)) {
          const key=segment(q.code,q.odds);
          const pay=factor(marketRule(q.code)!(...scores[index]),q.odds);
          const wipe=q.scores.reduce((n,s,i)=>n+(q.factors[i]===0?s.mass:0),0);
          const row=rows[key]??=[0,0,0,0,0,0];
          row[0]++;
          row[1]+=Number(pay===0)-wipe;
          row[2]+=Number(pay>1)-q.probability;
          row[3]+=pay-q.upside-q.recovery;
          row[4]+=pay;
          row[5]+=pay*pay;
        }
        for(const [key,row] of Object.entries(rows)){
          const out=bins[key]??=[0,0,0,0,0,0];
          for(const j of [0,1,2,3,4,5] as const) out[j]+=row[j]/row[0];
        }
      }
      batches.push({end,label:season.label,bins});
    }
  }
  writeFileSync("node_modules/.cache/risk/v2-batches.json",JSON.stringify(batches,(_,v)=>typeof v==="number"?+v.toFixed(6):v));
  console.log(batches.length,"groupes");
}
