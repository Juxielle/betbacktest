import { bucket, type RiskContext } from "../src/prediction/prudence";
import { scoreMarkets, type Offer } from "../src/prediction/scoreMarkets";
import type { Guarded, Decision } from "../src/prediction/prudence";
import { isForecast } from "../src/prediction/catalog";
import { forecastBooks, generate } from "../src/prediction/generate";
import { portfolioEvaluator } from "./allMarkets";
import { modelTestPlan } from "./modelTestPlan";
import { play } from "./play";

type Pick = { offer:Offer; edge:number; reliability:number; rank:number };

export function rate(offer: Offer, context: RiskContext, support = 0) {
  const sample = context.markets[bucket(offer.code,offer.odds)];
  if (!sample || sample[0] < 50 || offer.probability < .45) return;
  const [n,gross,square] = sample;
  const mean = gross/n;
  const error = Math.sqrt(Math.max(0,square/n-mean**2)/n);
  // Shrink extreme model estimates towards realized returns for similar lines.
  // This is a screening heuristic, not a confidence interval or a guarantee.
  const predicted = offer.upside + offer.recovery;
  const edge = .6*Math.min(1.15,predicted) + .4*mean - error - 1;
  const reliability = Math.min(1,n/400) / (1+error*5);
  if (!Number.isFinite(edge) || edge <= 0 || predicted <= 1) return;
  return {offer,edge,reliability,rank:edge+.35*offer.probability+.05*support};
}

export function prudentPlan(request: Guarded, archivedVotes?: Record<string,string[]>): Decision {
  const {matches,context,goal} = request;
  const manual = "model" in request ? request : undefined;
  const model = manual?.model ?? "meta";
  const max = Math.min(20,matches.length);
  const ceiling = context.limit ?? Infinity;
  const budget = "budget" in request ? Math.min(ceiling,request.budget) : ceiling;
  const stop = (reason:string,eligible=0):Decision => ({model,tickets:[],stakes:[],reason,eligible,experts:0});
  if (!max || budget < .01) return stop("Limite de perte atteinte ou aucun match disponible.");
  if (manual && (manual.rows ?? [{stake:manual.stake}]).some(row=>!Number.isFinite(row.stake) || row.stake<.01))
    throw Error("Mise par ticket invalide.");
  const books = manual && isForecast(manual.model) ? forecastBooks(manual,manual.model)
    : matches.map(m=>scoreMarkets(m));
  const support = new Map<string,number>();
  let votes = 0;
  if (!manual) for (const {id,weight} of context.experts) {
    try {
      const pool = { matches, history:request.history ?? [] };
      const ticket = archivedVotes ? archivedVotes[id] : isForecast(id)
        ? generate(pool,id,1,Math.min(2,max))[0]
        : play({...pool,model:id,count:1,size:Math.min(2,max),stake:10})[0];
      if (!ticket?.length) continue;
      votes++;
      for (const uid of ticket) support.set(uid,(support.get(uid) ?? 0)+weight);
    } catch { /* A model unable to make a prediction cannot vote. */ }
  }
  const weight = context.experts.reduce((n,e)=>n+e.weight,0) || 1;
  const picks = new Map<string,Pick>();
  const best:Pick[]=[];
  for(const book of books) {
    const choices: Pick[]=[];
    for (const q of book) {
      const p=rate(q,context,(support.get(q.uuid) ?? 0)/weight);
      if (!p) continue;
      choices.push(p);
      picks.set(q.uuid,p);
    }
    choices.sort((a,b)=>b.rank-a.rank);
    if (choices.length) best.push(choices[0]);
  }
  const eligible=best.length;
  if (!eligible) return stop("Aucune cote avec un historique suffisant et une espérance ajustée positive.");
  const limit = goal==="safety" ? .25 : goal==="capital" ? .35 : goal==="steady" ? .4 : goal==="positive" ? .6 : .5;
  const evaluate = portfolioEvaluator("protect");
  let winner: Decision | undefined;
  let high=-Infinity;
  function consider(lot:Pick[][]) {
    if(!lot.length || lot.some(t=>!t.length)) return;
    const games = lot.flat().map(p=>p.offer.match);
    // Limit correlated losses even across different markets on one fixture.
    if(new Set(games).size !== games.length) return;
    const chance=lot.map(t=>t.reduce((v,p)=>v*p.offer.recovery,1));
    if(chance.some(v=>v < (1-limit)*.7)) return;
    const confidence=lot.flat().reduce((sum,p)=>sum+p.reliability,0)/games.length;
    const fixed=manual ? lot.map((_,i)=>manual.rows?.[i].stake ?? manual.stake) : undefined;
    const cost=fixed ? Math.round(fixed.reduce((a,b)=>a+b,0)*100)/100
      : Math.floor(budget*100*(goal==="capital" ? .5 : 1)*confidence)/100;
    if(cost>ceiling || !Number.isFinite(cost) || Math.round(cost*100)<lot.length) return;
    if(lot.some((t,i)=>t.reduce((v,p)=>v*p.offer.odds,1)>Math.min(999999.9999,9999999999999/(fixed?.[i]??cost)))) return;
    const result=evaluate(lot.map(t=>t.map(p=>p.offer)),8192,cost,fixed);
    const r=result.risk;
    if(r.recovery < 1-limit || r.totalLoss>limit || !r.profit) return;
    const edge=lot.reduce((sum,t,i)=>sum+(t.reduce((v,p)=>v*(1+p.edge),1)-1)*Number(result.stakes[i])/cost,0);
    const score=goal==="positive" ? edge + .2*r.profit - .1*r.totalLoss :
      goal==="safety" ? r.recovery-.3*r.totalLoss :
      goal==="capital" ? r.recovery-.5*r.totalLoss-.2*r.volatility :
      goal==="steady" ? r.profit-.5*r.volatility :
      .5*r.profit+.3*r.recovery+.2*edge-.2*r.totalLoss;
    if(score>high) {
      high=score;
      winner={model: manual ? model : votes>=2 ? "meta" : "market",tickets:result.tickets,
        stakes:result.stakes,assessment:r,eligible,experts:manual ? model==="meta" ? context.experts.length : 0 : votes};
    }
  }
  if (manual && !isForecast(model)) {
    const deadline=performance.now()+8000;
    const minimum=model.startsWith("v15-") ? 2 : 1;
    const fixed=manual.rows?.length ?? manual.count;
    const sizes = manual.rows ? [undefined] : manual.size ? [manual.size] :
      Array.from({length:Math.min(20,eligible)},(_,i)=>i+1).filter(k=>k>=minimum);
    for(const size of sizes) for(const count of fixed ? [fixed] : [1,2,3,4,6,8]) {
      if(performance.now()>deadline) break;
      if((size ?? minimum)*count>eligible) continue;
      try {
        const plan=modelTestPlan({...manual, matches:matches.filter(m=>best.some(p=>p.offer.match===m.id)),
          experts:context.experts,goal:"protect",count,size});
        if (plan.every(t=>t.every(id=>picks.has(id)))) consider(plan.map(t=>t.map(id=>picks.get(id)!)));
      } catch { /* Incompatible dimensions are excluded. */ }
    }
  } else {
    for (const order of [best.sort((a,b)=>b.rank-a.rank),[...best].sort((a,b)=>b.edge-a.edge)]) {
      const count=manual?.rows?.length ?? manual?.count;
      for(let size=1;size<=Math.min(eligible,20);size++) {
        if(manual?.size && !manual.rows && size!==manual.size) continue;
        const lot:Pick[][]=[];
        for(let start=0;start<eligible && lot.length<(count ?? (manual ? 50 : 20));) {
          const length=manual?.rows?.[lot.length]?.size ?? size;
          const ticket=order.slice(start,start+length);
          if(!ticket.length || (ticket.length!==length && (manual?.rows?.[lot.length]?.size || manual?.size))) break;
          start+=length;
          if(ticket.reduce((v,p)=>v*p.offer.recovery,1)<(1-limit)*.7) break;
          lot.push(ticket);
          if(!count || count===lot.length) consider(lot);
        }
      }
    }
  }
  return winner ?? stop("Aucun lot compatible avec la mise, le modèle et le risque maximal.",eligible);
}
