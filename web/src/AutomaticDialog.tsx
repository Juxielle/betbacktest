import { useEffect, useRef, useState } from "react";
import type { Lab } from "./App";
import { GoalField, MatchSummary } from "./ModelDialog";
import { selectionLabel, oddsText } from "./markets";
import { modelLabel } from "./prediction/catalog";
import { displayedGames } from "./prediction/generate";
import { automaticGoals, type AutomaticGoal } from "./prediction/options";
import { protectedTest } from "./prediction/protectedTest";
import { prudent } from "./prediction/prudence";
import type { AutomaticPlan, AutomaticRequest } from "./prediction/request";
import { runEngine } from "./prediction/runEngine";
import { message } from "./shared/api/forms";
import { httpClient as api } from "./shared/api/httpClient";

type Props = {
  matches: Lab["matches"];
  wallet?: Lab["portfolios"][number];
  verified: boolean;
  singlesOnly: boolean;
  close: () => void;
  complete: () => void;
};

const cents = (value: string) => Math.round(Number(value)*100);

export function AutomaticDialog({matches,wallet,verified,singlesOnly,close,complete}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    return ()=>element.close();
  },[]);
  const [goal,setGoal]=useState<AutomaticGoal>("coverage");
  const [budget,setBudget]=useState("10");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [preview,setPreview]=useState<{plan:AutomaticPlan; key:string; ids:string[]; cost:number}>();
  const eligible=matches.filter(m=>m.phase==="NS" && m.data_origin==="live_provider");
  const games=displayedGames(eligible);
  const quotes=new Map(eligible.flatMap(m=>m.odds.map(q=>[q.uuid,{m,q}] as const)));
  const limit=cents(budget);
  const warning=!games.length ? "Aucun match à venir avec des cotes disponibles dans cette sélection."
    : !wallet ? "Définissez votre solde fictif avant de jouer."
    : !verified ? "Confirmez votre adresse e-mail avant de jouer."
    : limit>cents(wallet.available_balance) ? "Budget supérieur au solde virtuel." : "";

  async function submit(){
    if(busy || warning || !wallet) return;
    setBusy(true);
    setError("");
    try {
      if(preview){
        const {plan,key,ids}=preview;
        const mutations=plan.tickets.map((selections,i)=>({
          client_mutation_id:ids[i],portfolio_id:wallet.uuid,stake:plan.stakes[i],
          selections,instant:false,training:false,prediction_model:plan.model,
        }));
        const response=await api.post("/sync",{automatic:{goal,budget:(limit/100).toFixed(2)},mutations},
          {headers:{"Idempotency-Key":key}});
        const results=response.data.data.results;
        if(results.length!==mutations.length || results.some((r:{ticket?:unknown})=>!r.ticket))
          throw Error("Validation incomplète. Vérifiez vos tickets avant de réessayer.");
        complete();
        return;
      }

      const request:AutomaticRequest={matches:games,budget:limit/100,goal,singlesOnly,live:true};
      let plan:AutomaticPlan;
      if(prudent(goal)){
        request.history=(await api.get("/sports/history")).data.data.slice(-120);
        const labels=[...new Set(eligible.map(m=>m.competitionName??""))];
        const decision=await protectedTest(request,labels,request.budget);
        if(decision.exploratory || !decision.tickets.length)
          throw Error("Aucune mise · "+(decision.reason??"Critères de l’objectif non atteints."));
        plan=decision;
      }else{
        plan=await runEngine(request);
      }
      const cost=plan.stakes.reduce((sum,s)=>sum+cents(s),0);
      if(!plan.tickets.length || plan.tickets.length>50 || plan.stakes.length!==plan.tickets.length ||
        plan.stakes.some(s=>!Number.isSafeInteger(cents(s)) || cents(s)<1) || cost>limit ||
        plan.tickets.some(t=>!t.length || t.length>(singlesOnly?1:20) || t.some(id=>!quotes.has(id))))
        throw Error("Le lot proposé ne respecte pas le budget ou la sélection.");
      setPreview({plan,cost,key:crypto.randomUUID(),ids:plan.tickets.map(()=>crypto.randomUUID())});
    }catch(e){
      const reason=message(e);
      setError(reason==="expired" || reason==="odds_changed" ?
        "Match commencé ou cote modifiée. Fermez le formulaire et relancez Auto sur les matchs actualisés." : reason);
    }finally{setBusy(false);}
  }

  return <dialog ref={dialog} className="top-up model-dialog live-auto" aria-labelledby="auto-title"
    onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <form className="panel" aria-busy={busy} onSubmit={e=>{e.preventDefault();void submit();}}>
      <h2 id="auto-title">Jouer en automatique</h2>
      <MatchSummary matches={matches} eligible={games.length}/>
      <div className="model-fields">
        <GoalField hasDescription={goal !== "coverage"} goal={goal} busy={busy || !!preview} onChange={value=>{setGoal(value);setError("");}}/>
        <label>Budget total {wallet && "("+wallet.currency+")"}
          <input required type="number" min="0.01" max="999999999.99" step="0.01" inputMode="decimal"
            disabled={busy || !!preview} value={budget} onChange={e=>{setBudget(e.target.value);setError("");}}/>
        </label>
      </div>
      {goal !== "coverage" && <small id="goal-description">{prudent(goal)
        ? "Le modèle peut conserver une partie du budget ou ne proposer aucun ticket si les critères ne sont pas atteints."
        : automaticGoals[goal][1]}</small>}
      {preview && <>
        <strong>{modelLabel(preview.plan.model)} · {preview.plan.tickets.length} ticket{preview.plan.tickets.length>1?"s":""}</strong>
        {preview.plan.tickets.map((ticket,i)=><details key={preview.ids[i]}>
          <summary>Ticket {i+1} · {ticket.length} match{ticket.length>1?"s":""} · {preview.plan.stakes[i]} {wallet?.currency}
            {ticket.some(id=>quotes.get(id)?.q.provider==="Estimation BETLAB") && " · ≈ Cotes estimées"}</summary>
          {ticket.map(id=>{
            const {m,q}=quotes.get(id)!;
            return <p key={id}>{m.home} – {m.away} · {selectionLabel(q.selection,true)} × {oddsText(q.odds)} · {q.provider}</p>;
          })}
        </details>)}
        <b>Mise virtuelle · {(preview.cost/100).toFixed(2)} {wallet?.currency}</b>
      </>}
      {(warning || error) && <p role="alert">{warning || error}</p>}
      <div className="switches">
        <button type="button" disabled={busy} onClick={close}>Annuler</button>
        {preview && <button type="button" disabled={busy} onClick={()=>{setPreview(undefined);setError("");}}>Modifier</button>}
        <button className="primary" disabled={busy || !!warning}>{busy ? "En cours…" : preview ? "Valider" : "Générer"}</button>
      </div>
    </form>
  </dialog>;
}
