import { bucket } from "./prudence";

// Per-match residuals for each price range. Split Asian lines by side and
// direction, since the frequency of partial settlement varies with the line.
export function segment(code:string, odds:number) {
  const line=/^AH_(HOME|AWAY)_(-?\d+)$/.exec(code);
  return bucket(code,odds)+(line ? ":"+line[1]+":"+Math.sign(Number(line[2])) : "");
}
export type Residuals = [number,number,number,number,number,number];
export type BatchProfile = { end:string; label:string; bins:Record<string,Residuals> };
export type LossRecord = {
  end:string; label:string; count:number; length:number; share:number; predicted:number; actual:number;
  profit:number; won:number; roi:number;
};
export type Calibration = { bins:Record<string,Residuals>; losses:LossRecord[]; labels:string[] };
export type HistoryV2 = { batches:BatchProfile[]; losses:LossRecord[] };
export function calibrate(history:HistoryV2, before:string, labels:string[], keys:Set<string>):Calibration {
  const cutoff=Date.parse(before.slice(0,10))-86400000;
  const bins:Record<string,Residuals>={};
  for(const {end,label,bins:group} of history.batches) {
    const time=Date.parse(end);
    if(!(time<cutoff)) continue;
    const years=(cutoff-time)/31557600000;
    const w=(labels.includes(label)?1:.45)*Math.pow(.5,years/3);
    for(const [key,row] of Object.entries(group)) {
      if(!keys.has(key)) continue;
      const out=bins[key]??=[0,0,0,0,0,0];
      for(const j of [0,1,2,3,4,5] as const) out[j]+=w*row[j];
    }
  }
  return {bins,labels,losses:history.losses.filter(r=>Date.parse(r.end)<cutoff)};
}
