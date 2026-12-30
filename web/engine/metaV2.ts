import { segment, type Calibration } from "../src/prediction/calibration";
import type { Assessment,Decision,Guarded } from "../src/prediction/prudence";
import { scoreMarkets,type Offer } from "../src/prediction/scoreMarkets";
import { isForecast } from "../src/prediction/catalog";
import { generate } from "../src/prediction/generate";
import { play } from "./play";
import { portfolioEvaluator } from "./allMarkets";

// Reweight the original score distribution, preserving half-wins, half-losses
// and refunds. Never assign mass to outcomes the bet cannot produce.
export function adjustOffer(q:Offer, history:Calibration) {
  const row=history.bins[segment(q.code,q.odds)];
  if (!row || row[0]<30) return;
  const [n,lossError,winError,returnError,gross,square]=row;
  const category=(x:number)=>x===0 ? 0 : x>1 ? 2 : 1;
  const mass=[0,0,0];
  q.scores.forEach((s,i)=>{mass[category(q.factors[i])]+=s.mass;});
  const delta=[lossError,-lossError-winError,winError];
  const target=mass.map((p,i)=>p>0 ? Math.max(.1*p,p+delta[i]/(n+100)) : 0);
  const norm=target.reduce((a,b)=>a+b,0);
  let probability=0,recovery=0,upside=0;
  const scores=q.scores.map((s,i)=>{
    const f=q.factors[i], k=category(f);
    const weight=mass[k] ? s.mass*target[k]/mass[k]/norm : 0;
    if(f>1) probability+=weight;
    recovery+=weight*Math.min(1,f);
    upside+=weight*Math.max(0,f-1);
    return {...s,mass:weight};
  });
  const uncertainty=Math.sqrt(Math.max(0,square/n-(gross/n)**2)/n);
  const expected=Math.min(recovery+upside,q.recovery+q.upside+returnError/(n+100));
  const edge=Math.min(.15,expected-1-uncertainty);
  return {offer:{...q,scores,probability,recovery,upside},edge,uncertainty,wipe:target[0]/norm};
}

export function correctRisk(raw:Assessment, history:Calibration, count:number,length:number,share:number) {
  let weight=0, errors=0, profitError=0, shortfall=0;
  for (const r of history.losses) {
    const w=(history.labels.includes(r.label)?1:.5) /
      (1+Math.abs(count-r.count)+2*Math.abs(length-r.length)+3*Math.abs(share-r.share));
    weight+=w;
    errors+=w*(r.actual-r.predicted);
    profitError+=w*(r.won-r.profit);
    shortfall+=w*Math.max(0,-r.roi);
  }
  // Shrink sparse corrections towards the simulations. Do not lower the
  // modeled wipeout risk merely because a rare event has not occurred yet.
  const totalLoss=Math.min(1,raw.totalLoss+Math.max(0,errors)/(weight+30));
  const recovery=Math.min(1-totalLoss,raw.recovery);
  const profit=Math.max(0,Math.min(recovery,raw.profit+profitError/(weight+30)));
  return {totalLoss,recovery,profit,volatility:raw.volatility,shortfall:shortfall/(weight+30)};
}

function shares(cents:number,weights:number[]) {
  const sum=weights.reduce((a,b)=>a+b,0);
  const exact=weights.map(w=>1+(cents-weights.length)*w/sum);
  const amounts=exact.map(Math.floor);
  const order=exact.map((v,i)=>({i,r:v-amounts[i]})).sort((a,b)=>b.r-a.r);
  const extra=cents-amounts.reduce((a,b)=>a+b,0);
  for(const {i} of order.slice(0,extra)) amounts[i]++;
  return amounts.map(n=>n/100);
}

export function metaV2(request:Guarded, archived?:Record<string,string[]>):Decision & {raw?:Assessment} {
  const {context,matches}=request;
  const history=context.calibration;
  const manual="model" in request ? request : undefined;
  const cap=Math.floor((context.limit??Infinity)*100+1e-6);
  const budget="budget" in request ? Math.min(cap,Math.round(request.budget*100)) : cap;
  let experts=0,eligible=0;
  const stop=(reason:string):Decision=>({model:"meta",tickets:[],stakes:[],experts,eligible,reason});
  if (!history || !matches.length || budget<1) return stop("Historique ou budget insuffisant.");
  if(manual && manual.model!=="meta") throw Error("La V2 requiert le méta-modèle.");
  const support=new Map<string,number>();
  let total=0;
  for(const {id,weight} of context.experts) {
    try {
      const pool={matches,history:request.history??[]};
      const ticket=archived ? archived[id] : isForecast(id) ?
        generate(pool,id,1,Math.min(2,matches.length))[0] :
        play({...pool,model:id,count:1,size:Math.min(2,matches.length),stake:10})[0];
      if(!ticket?.length) continue;
      total+=weight; experts++;
      for(const uid of ticket) support.set(uid,(support.get(uid)??0)+weight);
    } catch { /* Missing predictions count as abstentions. */ }
  }
  const picks=matches.flatMap(game=>{
    const options=scoreMarkets(game).flatMap(q=>{
      const adj=adjustOffer(q,history);
      if(!adj || !(adj.edge>0) || adj.offer.probability<.4) return [];
      const vote=(support.get(q.uuid)??0)/(total||1);
      return [{...adj,rank:adj.edge+.25*adj.offer.recovery+.08*vote}];
    }).sort((a,b)=>b.rank-a.rank);
    return options.slice(0,1);
  });
  eligible=picks.length;
  if(!eligible) return stop("Aucun pari avec une espérance ajustée positive et assez d’historique.");
  const evaluate=portfolioEvaluator("profit");
  type Lot=typeof picks[];
  const seen=new Set<string>();
  const options:{lot:Lot;amounts:number[];score:number}[]=[];
  const count=manual?.rows?.length??manual?.count;
  const maxCount=manual?30:20;
  function assess(lot:Lot,amounts:number[],iterations:number) {
    const cost=Math.round(amounts.reduce((a,b)=>a+b,0)*100)/100;
    const share=Math.max(...amounts)/cost;
    const length=lot.flat().length/lot.length;
    const result=evaluate(lot.map(t=>t.map(p=>p.offer)),iterations,cost,amounts);
    const risk=correctRisk(result.risk,history!,lot.length,length,share);
    const edge=lot.reduce((n,t,i)=>n+(t.reduce((v,p)=>v*(1+p.edge),1)-1)*amounts[i]/cost,0);
    const score=.55*risk.profit+.25*risk.recovery+.2*edge-.15*risk.shortfall
      -.12*risk.volatility-.5*risk.totalLoss-.04*share;
    return {result,risk,score};
  }
  function propose(lot:Lot) {
    if(!lot.length || (count && count!==lot.length)) return;
    const odds=lot.map(t=>t.reduce((v,p)=>v*p.offer.odds,1));
    const wins=lot.map(t=>t.reduce((v,p)=>v*p.offer.probability,1));
    const loss=lot.reduce((v,t)=>v*(1-t.reduce((p,q)=>p*(1-q.wipe),1)),1);
    if(loss>.05 || Math.min(...wins)<.18 || Math.max(...odds)>999999.9999) return;
    const flat=lot.flat();
    const confidence=1/(1+6*flat.reduce((n,p)=>n+p.uncertainty,0)/flat.length);
    const cents=Math.floor(budget*confidence);
    if(!manual && cents<lot.length) return;
    const distributions=manual ? [lot.map((_,i)=>manual.rows?.[i].stake??manual.stake)]
      : [shares(cents,odds.map(()=>1)),shares(cents,wins),shares(cents,odds.map(o=>1/o))];
    for(const amounts of distributions) {
      if(amounts.some((a,i)=>!Number.isFinite(a)||a<.01||a*odds[i]>9999999999999)
        || amounts.reduce((s,a)=>s+Math.round(a*100),0)>cap) continue;
      const key=lot.map((t,i)=>amounts[i]+":"+t.map(p=>p.offer.uuid).sort().join(",")).sort().join("|");
      if(seen.has(key)) continue;
      seen.add(key);
      const {score,risk}=assess(lot,amounts,512);
      if(risk.totalLoss<=.08) options.push({lot:lot.slice(),amounts,score});
    }
  }
  for(const order of [
    [...picks].sort((a,b)=>b.rank-a.rank),
    [...picks].sort((a,b)=>b.edge-a.edge),
    [...picks].sort((a,b)=>a.wipe-b.wipe),
  ]) {
    for(const pattern of [[1],[2],[1,2],[2,1],[3],[1,3],[4]]) {
      const lot:Lot=[];
      for(let offset=0;offset<order.length && lot.length<(count??maxCount);) {
        const fixed=manual?.rows ? manual.rows[lot.length]?.size : manual?.size;
        const length=fixed??pattern[lot.length%pattern.length];
        if(length<1||length>20||!Number.isInteger(length)||(fixed && offset+length>order.length)) break;
        lot.push(order.slice(offset,offset+length));
        offset+=length;
        propose(lot);
      }
    }
  }
  const finals=options.sort((a,b)=>b.score-a.score).slice(0,12)
    .map(o=>assess(o.lot,o.amounts,8192)).filter(o=>o.risk.totalLoss<=.05 && o.risk.profit>=.55)
    .sort((a,b)=>b.score-a.score);
  if(!finals.length) return stop("Aucun lot compatible avec les limites et les seuils estimés de la V2.");
  const {result,risk}=finals[0];
  return {model:"meta",tickets:result.tickets,stakes:result.stakes,assessment:risk,raw:result.risk,eligible,experts};
}
