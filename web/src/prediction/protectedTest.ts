import { loadReport } from "./report";
import { runEngine } from "./runEngine";
import { bucket, contextFor, type Profile } from "./prudence";
import type { AutomaticRequest, ModelTestRequest } from "./request";
import type { Report } from "./ensemble";
import { calibrate,segment,type HistoryV2 } from "./calibration";

let history: Promise<Profile[]> | undefined;
let historyV2: Promise<HistoryV2> | undefined;
async function read<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw Error("Historique des risques indisponible.");
  return response.json();
}
export async function protectedTest(request: AutomaticRequest | ModelTestRequest, labels:string[], limit:number) {
  const {matches}=request;
  const count="model" in request ? request.rows?.length ?? request.count ?? 2 : 2;
  const size="model" in request ? request.size ?? request.rows?.[0]?.size ?? 2 : 2;
  const near=(values:number[],n:number)=>values.reduce((a,b)=>Math.abs(b-n)<Math.abs(a-n)?b:a);
  const format=near([2,4,6,8,10],count)+"-"+near([2,5,8,10,15,18,20],size);
  history ??= read<Profile[]>("/risk-history.json").catch(error=>{history=undefined;throw error;});
  if(request.goal==="v2") historyV2 ??= read<HistoryV2>("/calibration-v2.json")
    .catch(error=>{historyV2=undefined;throw error;});
  const [profiles,report,grid,v2] = await Promise.all([history,loadReport(),
    read<Report>("/model-grid/"+format+".json").catch(()=>undefined),request.goal==="v2"?historyV2:undefined]);
  const keys=new Set(matches.flatMap(m=>Object.entries(m.prices).map(([code,q])=>bucket(code,+q.odds))));
  const context=contextFor(profiles,report,matches[0]!.date,labels,keys,grid);
  context.limit=limit;
  if(v2) {
    const segments=new Set(matches.flatMap(m=>Object.entries(m.prices).map(([code,q])=>segment(code,+q.odds))));
    context.calibration=calibrate(v2,matches[0]!.date,labels,segments);
  }
  return runEngine({...request,context});
}
