import type { Expert, Report } from "./ensemble";
import { selectExperts } from "./ensemble";
import type { AutomaticGoal } from "./options";
import type { AutomaticRequest, ModelTestRequest, AutomaticPlan } from "./request";

export type Guarded = (AutomaticRequest | ModelTestRequest) & { context: RiskContext };
export type Assessment = { profit:number; recovery:number; totalLoss:number; volatility:number };
export type Decision = AutomaticPlan & { assessment?: Assessment; reason?: string; exploratory?: boolean; eligible:number; experts:number };

export function prudent(goal?: AutomaticGoal) {
  return goal === "auto" || goal === "v2" || goal === "safety" || goal === "capital" || goal === "positive" || goal === "steady";
}
export function bucket(code: string, odds: number) {
  const market = code.split("_")[0];
  const band = [1.2,1.4,1.6,1.8,2,2.5,3,4,6,10,Infinity].findIndex(x => odds < x);
  return market + ":" + band;
}
export type Samples = [number,number,number]; // count, gross return, squared return
export type Profile = {
  end: string; label: string;
  markets: Record<string,Samples>;
  affinity: Record<string,Record<string,Samples>>;
};
export type RiskContext = {
  calibration?: import("./calibration").Calibration;
  markets: Record<string,Samples>;
  experts: Expert[];
  limit?: number;
};
export function contextFor(profiles: Profile[], report: Report, before: string, labels: string[],
  keys: Set<string>, grid?: Report): RiskContext {
  const markets: Record<string,Samples> = {};
  const affinity: Record<string,Samples> = {};
  for (const profile of profiles) {
    if (!(Date.parse(profile.end)+86400000 < Date.parse(before.slice(0,10)))) continue;
    const weight = labels.includes(profile.label) ? 1 : .35;
    function add(target: Record<string,Samples>,key: string,values: Samples) {
      const row = target[key] ??= [0,0,0];
      for(const j of [0,1,2] as const) row[j]+=weight*values[j];
    }
    for (const [key,row] of Object.entries(profile.markets)) if (keys.has(key)) add(markets,key,row);
    for (const [id,rows] of Object.entries(profile.affinity))
      for (const [key,row] of Object.entries(rows)) if (keys.has(key)) add(affinity,id,row);
  }
  const baseline = selectExperts(report,before,labels);
  const specific = grid && grid.seasons.filter(s => Date.parse(s.end)+86400000 < Date.parse(before.slice(0,10))).length >= 5
    ? selectExperts(grid,before,labels) : [];
  const experts = new Map(baseline.map(e => [e.id,e.weight]));
  for (const e of specific) experts.set(e.id,(experts.get(e.id) ?? 0)+e.weight*.5);
  return {markets, experts:[...experts].map(([id,weight]) => {
    const [n,gross] = affinity[id] ?? [0,0];
    const adjustment = Math.max(-.25,Math.min(.25,(gross-n)/(n+80)));
    return {id,weight:weight*(1+adjustment)};
  }).sort((a,b)=>b.weight-a.weight).slice(0,5)};
}
