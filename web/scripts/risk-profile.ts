import { readFileSync, writeFileSync } from "node:fs";
import { bucket, type Samples, type Profile } from "../src/prediction/prudence";
import { marketRule, factor } from "../src/prediction/scoreMarkets";
import type { Report } from "../src/prediction/ensemble";
import type { replay } from "./season";

const read = (file: string) => JSON.parse(readFileSync(file,"utf8"));
const report: Report = read("public/model-report.json");
export function archive(competition: string, season: string): ReturnType<typeof replay> {
  return read("node_modules/.cache/model-replay/"+competition+"_"+season+".json");
}
function add(table: Record<string,Samples>, key: string, value: number) {
  const row = table[key] ??= [0,0,0];
  row[0]++; row[1]+=value; row[2]+=value*value;
}
export function buildProfiles() {
  const profiles = report.seasons.map(s => {
    const profile: Profile = { end:s.end,label:s.label,markets:{},affinity:{} };
    for(const batch of archive(s.competition,s.season)) {
      const settled = new Map<string,{key:string;value:number}>();
      for(const [i,game] of batch.matches.entries()) {
        // Average correlated lines in one odds band once per match.
        const bins = new Map<string,number[]>();
        for(const [code,quote] of Object.entries(game.prices)) {
          const key=bucket(code,+quote.odds);
          const value=factor(marketRule(code)!(...batch.scores[i]),+quote.odds);
          settled.set(quote.uuid,{key,value});
          if(!bins.has(key)) bins.set(key,[]);
          bins.get(key)!.push(value);
        }
        for(const [key,values] of bins) add(profile.markets,key,values.reduce((a,b)=>a+b,0)/values.length);
      }
      for(const [id,ticket] of Object.entries(batch.predictions)) for(const uid of ticket) {
        const {key,value}=settled.get(uid)!;
        add(profile.affinity[id] ??= {},key,value);
      }
    }
    return profile;
  });
  writeFileSync("public/risk-history.json",JSON.stringify(profiles));
  console.log(profiles.length,"profils historiques");
}
