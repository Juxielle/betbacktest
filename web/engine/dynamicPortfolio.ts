import { ticketStats } from './calculations'
import { knownBefore, dayStart, matchDay, matchInstant } from './temporalForm'
import type { HistoricalMatch } from './backtesting'
import { prepareForecasts } from './hybridForecast'
import { rankMatches, selectMatches } from './matchSelection'
import { buildLongTickets } from './longTicketBuilder'
import { buildLastMile } from './portfolioLastMile'
import { optimize } from './optimizer'
import { gapWeights, optimizeGap } from './perfectGap'
import { outcomeMass, portfolioForecast, type PortfolioForecast } from './dynamicCoverage'
import { allocateScenarios, optimizeScenarios } from './selectionPipeline'
import { validateTicket } from './generator'
import { v11Reference } from './sizeAdaptive'
import { singles, type Config, type Match, type Single, type Ticket } from './types'

import { dynamicModels } from '../src/prediction/options'
export { dynamicModels }
export type DynamicModel=typeof dynamicModels[number]
export const dynamicLengths=[2,3,4,5,6,7,8,10,12,15,20,30]
export const ticketLengths=Array.from({length:29},(_,i)=>i+2)
import { objectives, type AutomaticGoal } from '../src/prediction/options'
export { objectives }
export type DynamicObjective=typeof objectives[number]
export interface DynamicRequest {
  displayedRound?: boolean
  automaticTest?: boolean
  goal?: AutomaticGoal
  minMatches?:number;maxMatches?:number
  day:string;budget:number;minimum:number;maximum:number;preferred?:number;objective:DynamicObjective;risk:number;
  form:boolean;limit:number;fixed?:{model?:DynamicModel;length?:number;count?:number}
}
export interface DynamicEvidence {
  day:string; availableAt:string; model:DynamicModel; length:number; count:number;
  perfect:number; high:number; near:number; forecast:number; best:number; expected:number; dc:number;
  concentration:number; diversity:number
}
export interface DynamicPortfolioConfiguration {
  modelId:DynamicModel;matchSelectionStrategy:string;matchCount:number;ticketCount:number;stakePerTicket:number;totalStake:number;
  objective:DynamicObjective;scenarioAllocation:string;confidenceLevel:'Faible'|'Modérée'
}
const mean=(values:number[])=>values.length?values.reduce((s,n)=>s+n,0)/values.length:0
const clamp=(n:number)=>Math.min(1,Math.max(0,n))
const roundMoney=(amount:number)=>Math.round(amount*100)
export function validateDynamicRequest(request:DynamicRequest) {
  const amounts=[request.budget,request.minimum,request.maximum,request.preferred ?? request.minimum]
  if(amounts.some(x=>!Number.isFinite(x) || x<=0 || Math.abs(x*100-roundMoney(x))>1e-5 || !Number.isSafeInteger(roundMoney(x))))
    throw new Error('Saisissez des montants positifs, avec au plus deux décimales.')
  if(request.minimum>request.maximum || request.preferred!==undefined && (request.preferred<request.minimum || request.preferred>request.maximum))
    throw new Error('La mise préférée doit être comprise entre les deux limites.')
  if(request.budget<request.minimum) throw new Error('Le budget est inférieur à la mise minimale.')
  const {minMatches=2,maxMatches=30,fixed}=request
  if(!ticketLengths.includes(minMatches) || !ticketLengths.includes(maxMatches))
    throw new Error('Indiquez un nombre entier de 2 à 30 matchs par ticket.')
  if(minMatches>maxMatches) throw new Error('Le minimum de matchs dépasse le maximum.')
  if(fixed?.length!==undefined && (!ticketLengths.includes(fixed.length) || fixed.length<minMatches || fixed.length>maxMatches))
    throw new Error('La longueur fixe doit respecter les limites de matchs par ticket.')
  if(fixed?.count!==undefined) {
    if(!Number.isInteger(fixed.count) || fixed.count<1 || fixed.count>20) throw new Error('Indiquez un nombre entier de 1 à 20 tickets.')
    if(fixed.count*roundMoney(request.minimum)>roundMoney(request.budget))
      throw new Error('Budget insuffisant pour ce nombre de tickets à la mise minimale.')
  }
  if(!Number.isFinite(dayStart(request.day)) || !objectives.includes(request.objective) || !Number.isFinite(request.risk) ||
    request.risk<0 || request.risk>100 || !Number.isInteger(request.limit) || request.limit<8 || request.limit>120 ||
    fixed?.model && !dynamicModels.includes(fixed.model)) throw new Error('Vérifiez la journée et les réglages.')
}
export function allocateBudget(request:DynamicRequest,count:number,prudent:boolean) {
  const budget=roundMoney(request.budget), min=roundMoney(request.minimum), max=roundMoney(request.maximum)
  if(request.automaticTest) {
    if(budget<min*count || budget>max*count) return
    return {stake:request.budget/count,total:request.budget,remaining:0}
  }
  const target=roundMoney(request.preferred ?? request.budget/4)
  const available=prudent?Math.max(min*count,Math.floor(budget*.65)):budget
  const stake=Math.min(max,Math.max(min,target),Math.floor(Math.min(available,budget)/count))
  if(stake<min) return
  return {stake:stake/100,total:stake*count/100,remaining:(budget-stake*count)/100}
}
// Distribute the amount above the minimum by estimated ticket probability.
// Recompute shares whenever a ticket reaches its ceiling, in integer cents.
export function weightedStakes(request:DynamicRequest,total:number,tickets:Ticket[]) {
  const stakes=allocateStakes(request,total,tickets.map(ticketStats))
  return tickets.map((t,i)=>({...t,stake:stakes[i]}))
}

export function allocateStakes(request:Pick<DynamicRequest,'minimum'|'maximum'|'goal'>,total:number,
  tickets:{chance:number;odds:number}[]) {
  const floor=roundMoney(request.minimum), cap=roundMoney(request.maximum)
  const amounts=tickets.map(()=>floor)
  let left=roundMoney(total)-floor*tickets.length
  let active=tickets.map(({chance,odds},i)=>{
    const weight=request.goal==='coverage'?1:request.goal==='protect'?chance**2:
      request.goal==='gain'?chance*Math.max(0,odds-1):chance
    return {i,weight}
  })
    .sort((a,b)=>b.weight-a.weight)
  while(left>0 && active.length) {
    const sum=active.reduce((s,t)=>s+t.weight,0)
    const shares=active.map(t=>({...t,share:left*(sum?t.weight/sum:1/active.length)}))
    const capped=shares.filter(t=>t.share>=cap-floor)
    if(capped.length) {
      for(const {i} of capped) {amounts[i]=cap;left-=cap-floor}
      active=shares.filter(t=>t.share<cap-floor)
      continue
    }
    for(const {i,share} of shares) {amounts[i]+=Math.floor(share);left-=Math.floor(share)}
    shares.sort((a,b)=>b.share%1-a.share%1 || b.weight-a.weight)
    for(const {i} of shares.slice(0,left)) amounts[i]++
    break
  }
  return amounts.map(amount=>amount/100)
}

export function lengthLabel(tickets:Ticket[]) {
  const sizes=tickets.map(t=>t.picks.length)
  const low=Math.min(...sizes),high=Math.max(...sizes)
  return low===high?String(high):low+'–'+high
}

// Keep a longer ticket and try shorter variants of the strongest combinations.
export function mixedTickets(tickets:Ticket[],config:Config,lengths=dynamicLengths,graduated=false) {
  const options=lengths.filter(n=>n<config.fixed)
  if(!options.length || tickets.length<2) return
  const mixed=tickets.slice()
  const order=tickets.map((t,i)=>({i,chance:ticketStats(t).chance})).sort((a,b)=>b.chance-a.chance)
  let changed=0
  const target=graduated?tickets.length-1:Math.floor(tickets.length/2)
  for(const {i} of order) {
    const t=tickets[i]
    const shorter=graduated?options[Math.floor(changed*options.length/target)]:options[options.length-1]
    const picks=t.picks.slice().sort((a,b)=>b.probability-a.probability).slice(0,shorter)
    if(validateTicket(picks,{...config,fixed:shorter,method:t.method},mixed.filter((_,j)=>j!==i))) continue
    mixed[i]={...t,picks}
    if(++changed>=target) break
  }
  return changed?mixed:undefined
}

export function modelPerformance(evidence:DynamicEvidence[],before:string,model:DynamicModel,length:number,count:number) {
  const rows=evidence.filter(r=>r.model===model && r.length===length && r.count===count &&
    r.day<before && Date.parse(r.availableAt)<dayStart(before))
  const perfect=mean(rows.map(r=>r.perfect))
  const correction=rows.length>=2?Math.max(-.15,Math.min(.15,(perfect-mean(rows.map(r=>r.forecast)))*rows.length/(rows.length+8))):0
  return {days:rows.length,perfect,high:mean(rows.map(r=>r.high)),near:mean(rows.map(r=>r.near)),
    expected:mean(rows.map(r=>r.expected)),dc:mean(rows.map(r=>r.dc)),concentration:mean(rows.map(r=>r.concentration)),
    diversity:mean(rows.map(r=>r.diversity)),brier:mean(rows.map(r=>(r.forecast-r.perfect)**2)),
    stability:rows.length>=2?1-(Math.max(...rows.map(r=>r.best))-Math.min(...rows.map(r=>r.best)))/length:0,
    correction}
}
export function recoveryModel(evidence:DynamicEvidence[],day:string,length:number,count:number):DynamicModel {
  const current=modelPerformance(evidence,day,'Current',length,count)
  if(current.days<2) return 'Current'
  return (['V12','V12.1','V13'] as const).reduce<DynamicModel>((best,model)=>{
    const currentBest=modelPerformance(evidence,day,best,length,count)
    const challenger=modelPerformance(evidence,day,model,length,count)
    return challenger.days===current.days && challenger.perfect>currentBest.perfect?model:best
  },'Current')
}
export function dynamicSettings(length:number,count:number):Config {
  return {...v11Reference,fixed:length,count,overlap:100,exposure:0,favorites:1,simulations:1024,
    localIterations:120,evaluationBudget:18000,timeBudget:650}
}
type DayRank=ReturnType<typeof rankMatches>[number]
export function analyzeDynamicDay(pool:Match[],day:string,form:boolean,records:HistoricalMatch[],cutoff?:number,displayedRound=false) {
  const matches=[...new Map(pool.filter(m=>(displayedRound || matchDay(m)===day) && singles.every(o=>Number.isFinite(m.odds[o]) && m.odds[o]>1) &&
    (cutoff===undefined || m.date.length>10 && matchInstant(m)>cutoff)).map(m=>[m.id,m])).values()]
  const before=knownBefore(records,Math.min(dayStart(day),cutoff ?? Infinity))
  const scored=form?prepareForecasts(matches,'auto',before,day,'kickoff',before):matches.map(m=>({...m,forecast:undefined}))
  return {pool:scored,rows:rankMatches(scored,dynamicSettings(2,1),undefined,form)}
}
export function buildDynamicTickets(pool:Match[],config:Config,model:DynamicModel,evidence:DynamicEvidence[],day:string,ranked?:DayRank[],preview=false) {
  const current=(c=config)=>optimize(pool,c,undefined,undefined,false).tickets
  if(model==='Recovery') return buildDynamicTickets(pool,config,recoveryModel(evidence,day,config.fixed,config.count),evidence,day,ranked)
  if(model==='Pivot') return current({...config,method:5,pivotAware:true})
  if(model==='Max Hit') return current({...config,adaptiveMode:4})
  if(model==='Progressive') return buildLongTickets(pool,config,1,undefined,undefined,'strict',false).tickets
  if(model==='V12') return buildLongTickets(pool,config,5,undefined,undefined,'pillars',false).tickets
  if(model==='V12.1') return buildLastMile(pool,config,3,undefined,undefined,false).tickets
  if(model==='V14') return optimizeGap(current(),config,gapWeights,{criticalFirst:true})
  if(model==='V13') {
    const selected=preview && ranked?
      ranked.filter(r=>r.multiple.length).slice(0,config.fixed).map(r=>r.match):
      selectMatches(pool,config.fixed,config,'Set Optimizer',{explain:false,stability:false,withForm:pool.some(m=>!!m.forecast?.weight)}).matches
    if(selected.length!==config.fixed) throw new Error('Pas assez de marchés admissibles.')
    return allocateScenarios(optimizeScenarios(selected,config),config)
  }
  return current()
}
export interface DynamicCandidate {
  configuration:DynamicPortfolioConfiguration;tickets:Ticket[];forecast:PortfolioForecast;
  score:number;history:ReturnType<typeof modelPerformance>;remaining:number;effectiveModel:DynamicModel
}
export interface DynamicRecommendation {
  day:string;request:DynamicRequest;pool:Match[];analysis:DayRank[];candidates:DynamicCandidate[];
  searched:number;screened:number;failures:number;limited:boolean;historicalReplay:boolean;elapsed:number
}
function scorePortfolio(metrics:PortfolioForecast,history:ReturnType<typeof modelPerformance>,request:DynamicRequest,
  model:DynamicModel) {
  const risk=request.objective==='Précision'?0:request.objective==='Couverture'?1:request.objective==='Personnalisé'?request.risk/100:.5
  const historicalWeight=Math.min(.35,history.days/(history.days+10))
  const p=clamp(metrics.perfect+history.correction)
  const almostPerfect=Math.max(0,metrics.high-metrics.perfect)
  const near=Math.max(0,metrics.near-metrics.high)
  const modeled=(.76-.27*risk)*p+.12*almostPerfect+.05*near+
    (.03+.17*risk)*metrics.coverage+(.02+.11*risk)*metrics.diversity+.04*metrics.expected/metrics.averageLength
  const observed=.76*history.perfect+.17*(history.high-history.perfect)+.07*(history.near-history.high)-.08*history.brier
  const weakComparison=!request.fixed?.model && model!=='Current' && history.days<2?.012:0
  const quality=(1-historicalWeight)*modeled+historicalWeight*observed-.13*metrics.concentration-.025*metrics.similarity
    -.04*metrics.critical-weakComparison
  switch(request.goal) {
    case 'coverage': return .65*metrics.perfect+.2*metrics.diversity+.15*metrics.coverage
    case 'gain': return metrics.upside
    case 'protect': return .7*metrics.recoveryProbability+.3*metrics.strongestChance
    case 'profit': return metrics.profitProbability
  }
  return .7*metrics.profitProbability+.3*quality
}

export function optimizeDynamicPortfolio(input:Match[],request:DynamicRequest,evidence:DynamicEvidence[],records:HistoricalMatch[],
  progress:(fraction:number)=>void=()=>{},cutoff?:number,
  assessMarkets?:(tickets:Ticket[],iterations:number)=>number):DynamicRecommendation {
  const started=performance.now()
  validateDynamicRequest(request)
  const {pool,rows}=analyzeDynamicDay(input,request.day,request.form,records,cutoff,request.displayedRound)
  if(pool.length<2) throw new Error('Deux matchs admissibles avec des cotes sont nécessaires pour cette journée.')
  const maxCount=Math.min(20,Math.floor(roundMoney(request.budget)/roundMoney(request.minimum)))
  const counts=request.fixed?.count!==undefined?[request.fixed.count]:[...new Set([1,2,3,4,5,6,8,10,12,15,20,maxCount])].filter(c=>c<=maxCount)
  const automatic=request.minMatches===undefined && request.maxMatches===undefined && request.fixed?.length===undefined
  const lengths=(automatic || request.automaticTest?dynamicLengths:ticketLengths).filter(n=>n<=pool.length &&
    n>=(request.minMatches ?? 2) && n<=(request.maxMatches ?? 30) &&
    (request.fixed?.length===undefined || n===request.fixed.length))
  if(!lengths.length) throw new Error(`Seulement ${pool.length} matchs admissibles pour cette journée. Réduisez le nombre de matchs demandé.`)
  // Automatic tests can also combine singles and intermediate sizes in one batch.
  const allowed=request.automaticTest && request.fixed?.length===undefined
    ? [1,...ticketLengths].filter(n=>n>=(request.minMatches ?? 1) && n<=lengths[lengths.length-1])
    : lengths
  const pairs=counts.flatMap((_,i)=>lengths.map((length,j)=>({length,count:counts[(i+j)%counts.length]}))).filter(p=>p.count<=maxCount)
  if(!pairs.length) throw new Error('La configuration dépasse le pool ou le budget disponible.')
  const forecastCache=new Map<string,PortfolioForecast>()
  const models=request.fixed?.model?[request.fixed.model]:dynamicModels
  let screened=0,searched=0,failures=0
  const deadline=performance.now()+Math.max(4500,request.limit*200)
  function candidate(tickets:Ticket[],model:DynamicModel,length:number,count:number,iterations:number):DynamicCandidate {
    const config=dynamicSettings(length,count)
    if(tickets.length!==count || tickets.some((t,i)=>!allowed.includes(t.picks.length) ||
      validateTicket(t.picks,{...config,fixed:t.picks.length,method:t.method},tickets.filter((_,j)=>j!==i)))) throw new Error('Portefeuille incomplet ou inadmissible.')
    const mixed=tickets.some(t=>t.picks.length!==length)
    const history=modelPerformance(mixed?[]:evidence,request.day,model,length,count)
    const confidenceLevel=history.days>=5?'Modérée':'Faible'
    const money=allocateBudget(request,count,confidenceLevel==='Faible')
    if(!money) throw new Error('Mise minimum indisponible.')
    tickets=weightedStakes(request,money.total,tickets)
    if(!assessMarkets && tickets.some(t=>!Number.isFinite(ticketStats(t).gross) ||
      (request.automaticTest && (ticketStats(t).gross>9999999999999 || t.picks.reduce((p,q)=>p*q.odds,1)>999999.9999))))
      throw new Error('Gain théorique hors plage.')
    const key=JSON.stringify(tickets.map(t=>t.picks.map(p=>[p.match.id,p.market])))+'|'+tickets.map(t=>t.stake).join(',')+'|'+iterations
    let forecast=forecastCache.get(key)
    if(!forecast){forecast=portfolioForecast(tickets,config,iterations);forecastCache.set(key,forecast)}
    if(!assessMarkets && count>1 && forecast.similarity>.90) throw new Error('Portefeuille trop redondant.')
    const effectiveModel=model==='Recovery'?recoveryModel(evidence,request.day,length,count):model
    return {configuration:{modelId:model,matchSelectionStrategy:effectiveModel==='V13'?'Set Optimizer':'Sélection du moteur retenu',matchCount:length,
      ticketCount:count,stakePerTicket:money.stake,totalStake:money.total,objective:request.objective,
      scenarioAllocation:effectiveModel==='V13'?'Allocation par couverture marginale':effectiveModel==='V14'?'Réallocation V14':'Allocation du moteur retenu',
      confidenceLevel},tickets,forecast,
      score:assessMarkets?.(tickets,iterations) ?? scorePortfolio(forecast,history,request,model),history,remaining:money.remaining,effectiveModel}
  }
  const shortcuts=pairs.map(({length,count},index)=>{
    let score=-Infinity
    if(performance.now()<deadline) {
      try {
        const config=dynamicSettings(length,count)
        const sample=buildDynamicTickets(pool,config,'V13',evidence,request.day,rows,true)
        score=candidate(sample,'V13',length,count,384).score
      } catch { failures++ }
      screened++
    }
    progress(.33*(index+1)/pairs.length)
    return {length,count,score}
  }).sort((a,b)=>b.score-a.score || a.count-b.count || a.length-b.length)
  const perPair=request.automaticTest?models.length:models.length===1?1:3
  const finalists=Math.max(2,Math.floor(request.limit/perPair))
  const best=shortcuts[0]
  const varied=shortcuts.find(p=>p.length!==best.length && p.count!==best.count && p.count>1 && p.length>2 && isFinite(p.score))
  const shortlist=[...new Set([best,...(varied?[varied]:[]),
    ...shortcuts.slice(0,Math.ceil(finalists*.5)),
    ...lengths.flatMap(length=>shortcuts.find(c=>c.length===length) ?? []),...shortcuts])].slice(0,finalists)
  const queue=shortlist.map(pair=>{
    if(request.automaticTest) return {pair,chosen:[...models]}
    const ranked=models.filter(m=>m!=='Current').map(model=>({model,h:modelPerformance(evidence,request.day,model,pair.length,pair.count)}))
      .sort((a,b)=>b.h.days-a.h.days || b.h.perfect-a.h.perfect || b.h.high-a.h.high || a.h.brier-b.h.brier)
    const chosen=request.fixed?.model?[request.fixed.model]:
      ['Current',...(ranked.some(m=>m.h.days>=2)?ranked.slice(0,2).map(m=>m.model):['V13','Max Hit'])] as DynamicModel[]
    return {pair,chosen:[...new Set(chosen)]}
  }).flatMap(({pair,chosen},i)=>chosen.map((model,priority)=>({...pair,model,priority:request.automaticTest?i:priority}))).sort((a,b)=>a.priority-b.priority).slice(0,request.limit)
  const candidates:DynamicCandidate[]=[]
  const built=new Map<string,Ticket[]>()
  const seen=new Set<string>()
  for(const {model,length,count} of queue) {
    if(searched >= (request.automaticTest ? models.length : 1) && (candidates.length || searched>=3) && performance.now()>=deadline) break
    searched++
    try {
      const key=(model==='Recovery'?recoveryModel(evidence,request.day,length,count):model)+':'+length+':'+count
      let tickets=built.get(key)
      if(!tickets){tickets=buildDynamicTickets(pool,dynamicSettings(length,count),model,evidence,request.day);built.set(key,tickets)}
      const config=dynamicSettings(length,count)
      const variants=[tickets,mixedTickets(tickets,config,lengths)]
      if(request.automaticTest) variants.push(mixedTickets(tickets,config,allowed,true))
      for(const variant of variants) {
        if(!variant) continue
        try {
          const entry=candidate(variant,model,length,count,1536)
          const fingerprint=JSON.stringify(entry.tickets.map(t=>t.picks.map(p=>p.match.id+':'+p.market).sort()).sort())
          if(!seen.has(fingerprint)){seen.add(fingerprint);candidates.push(entry)}
        } catch {failures++}
      }
    } catch {failures++}
    progress(.33+.65*searched/queue.length)
  }
  if(!candidates.length) throw new Error('Aucun portefeuille fiable dans les limites de budget et de calcul demandées.')
  candidates.sort((a,b)=>b.score-a.score || a.configuration.totalStake-b.configuration.totalStake)
  const formats=new Set<string>()
  const ranked=candidates.filter(c=>{
    const key=lengthLabel(c.tickets)+'x'+c.tickets.length
    if(formats.has(key)) return false
    formats.add(key)
    return true
  }).slice(0,4)
  const mixedFinalist=candidates.find(c=>c.tickets.some(t=>t.picks.length!==c.configuration.matchCount))
  if(mixedFinalist && !ranked.includes(mixedFinalist)) ranked.push(mixedFinalist)
  for(const entry of ranked) {
    entry.forecast=portfolioForecast(entry.tickets,dynamicSettings(entry.configuration.matchCount,entry.configuration.ticketCount),8192)
    entry.score=assessMarkets?.(entry.tickets,8192) ?? scorePortfolio(entry.forecast,entry.history,request,entry.configuration.modelId)
  }
  const viable=ranked.filter(entry=>assessMarkets ? Number.isFinite(entry.score) : entry.forecast.near>0 || entry.history.days>=2 && entry.history.near>0)
  if(!viable.length) throw new Error('Les simulations et l’historique sont insuffisants pour recommander cette configuration.')
  viable.sort((a,b)=>b.score-a.score)
  progress(1)
  return {day:request.day,request,pool,analysis:rows,candidates:viable,searched,screened,failures,
    historicalReplay:cutoff===undefined,elapsed:performance.now()-started,limited:searched<queue.length || screened<pairs.length}
}

export function settleDynamic(tickets:Ticket[],results:ReadonlyMap<string,Single>) {
  return tickets.map(ticket=>{
    const settled=ticket.picks.every(p=>results.has(p.match.id))
    const hits=ticket.picks.filter(p=>outcomeMass(p.market,results.get(p.match.id)))
    return {settled,hits:hits.length,exact:hits.filter(p=>p.market.length===1).length,dc:hits.filter(p=>p.market.length>1).length,
      errors:ticket.picks.flatMap(p=>results.has(p.match.id) && !outcomeMass(p.market,results.get(p.match.id))?[{
        match:p.match.home+' – '+p.match.away,pick:p.market,actual:results.get(p.match.id)
      }]:[]),gross:settled && hits.length===ticket.picks.length?ticketStats(ticket).gross:0}
  })
}
