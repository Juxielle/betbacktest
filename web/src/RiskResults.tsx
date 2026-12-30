import { useQuery } from "@tanstack/react-query";
import { automaticGoals, type AutomaticGoal } from "./prediction/options";

type Summary = {
  groups:number;active:number;spent:number;net:number;profitable:number;lost:number;drawdown:number;
  longest:number;months:number;positiveMonths:number;matches:number;used:number;ruined:number;
  estimatedProfit:number; estimatedLoss:number;
};
const percent = (n:number,d=1) => d ? (n/d).toLocaleString("fr-FR",{style:"percent",maximumFractionDigits:2}) : "—";
export function RiskResults() {
  const query=useQuery({queryKey:["risk-test"],queryFn:async ()=>{
    const r=await fetch("/risk-test.json");
    if(!r.ok) throw Error();
    return await r.json() as Record<string,Summary>;
  },staleTime:Infinity});
  return <details className="ranking-method risk-report">
    <summary>Objectifs prudents · résultats historiques</summary>
    <p>Tests automatiques depuis janvier 2025, toutes compétitions. Capital fictif initial de 1 000 unités, budget maximal de 10 par groupe. Les profils utilisent uniquement les saisons déjà terminées. Les archives ont déjà servi à évaluer les modèles.</p>
    {query.isPending && <p>Chargement…</p>}
    {query.isError && <p>Rapport indisponible.</p>}
    {query.data && Object.entries(query.data).map(([goal,s])=><details key={goal}>
      <summary><b>{automaticGoals[goal as AutomaticGoal][0]}</b> · ROI {percent(s.net,s.spent)} · {s.active}/{s.groups} joués</summary>
      <div className="rank-detail">
        <span>Net {(s.net/100).toFixed(2)} · Misé {(s.spent/100).toFixed(2)}</span>
        <span>Groupes bénéficiaires {s.profitable}/{s.active} ({percent(s.profitable,s.active)}) · estimation moyenne {percent(s.estimatedProfit,s.active)}</span>
        <span>Perte de toute la mise {s.lost}/{s.active} ({percent(s.lost,s.active)}) · estimation moyenne {percent(s.estimatedLoss,s.active)}</span>
        <span>Abstentions {s.groups-s.active} · Matchs écartés {percent(s.matches-s.used,s.matches)}</span>
        <span>Recul maximal du capital {percent(s.drawdown)} · Série maximale de pertes {s.longest}</span>
        <span>Mois bénéficiaires {s.positiveMonths}/{s.months} mois actifs</span>
        <span>Capital insuffisant dans {s.ruined}/2 000 trajectoires simulées</span>
      </div>
    </details>)}
    <p>Le test de résistance rééchantillonne les résultats par blocs de cinq groupes sur un horizon de 500 groupes. Même avec zéro rupture observée, une perte du capital reste possible. Les résultats historiques ne prédisent pas les gains futurs.</p>
  </details>;
}
