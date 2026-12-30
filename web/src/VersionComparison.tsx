import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

type Stats = {
  active:number;spent:number;net:number;profit:number;negative:number;total:number;
  dd:number;longest:number;losses:number;predicted:number;expected:number;
  count:number;failed:number;markets:Record<string,number>;
};
type Comparison = { groups:number; common:number; v1:Stats;v2:Stats;commonV1:Stats;commonV2:Stats };
const periods = {history:"Historique",first:"2025",last:"2026",future:"Après le 30/12/2026"};
type Period = keyof typeof periods;
const pct = (n:number,d=1) => d ? (n/d).toLocaleString("fr-FR",{style:"percent",maximumFractionDigits:2}) : "—";
const money=(n:number)=>(n/100).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2});
const metrics:[string,(s:Stats)=>string][]=[
  ["Rendement (ROI)",s=>pct(s.net,s.spent)],["Bilan net",s=>money(s.net)],
  ["Total misé",s=>money(s.spent)],["Groupes joués",s=>String(s.active)],
  ["Bénéficiaires",s=>pct(s.profit,s.active)],["Déficitaires",s=>String(s.negative)],
  ["Mise perdue en totalité",s=>s.total+" / "+s.active],
  ["Pertes cumulées",s=>money(s.losses)],["Recul maximal",s=>pct(s.dd)],
  ["Pertes consécutives",s=>String(s.longest)],["Tickets perdants",s=>pct(s.failed,s.count)],
  ["Perte totale estimée",s=>pct(s.predicted,s.active)],["Perte totale observée",s=>pct(s.total,s.active)],
];
export function VersionComparison(){
  const [period,setPeriod]=useState<Period>("history");
  const [common,setCommon]=useState(false);
  const result=useQuery({queryKey:["auto-v2"],queryFn:async()=>{
    const response=await fetch("/auto-v2.json",{cache:"no-cache"});
    if(!response.ok) throw Error();
    return await response.json() as Record<Period,Comparison>;
  }});
  const data=result.data?.[period];
  const pair=data && (common?[data.commonV1,data.commonV2]:[data.v1,data.v2]);
  return <details className="risk-report version-report">
    <summary>Auto intelligent · comparaison V1 et V2</summary>
    <div className="version-controls">
      <select aria-label="Période de comparaison" value={period} onChange={e=>setPeriod(e.target.value as Period)}>
        {Object.entries(periods).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
      <label><input type="checkbox" checked={common} onChange={e=>setCommon(e.target.checked)}/> Groupes communs</label>
    </div>
    {result.isPending && <p>Chargement…</p>}
    {result.isError && <p>Comparaison indisponible.</p>}
    {data && pair && (data.groups ? <>
      <p>{data.groups} groupes étudiés · {data.common} joués par les deux versions</p>
      <table>
        <thead><tr><th>Indicateur</th><th>V1</th><th>V2</th></tr></thead>
        <tbody>{metrics.map(([name,format])=><tr key={name}>
          <th scope="row">{name}</th>{pair.map((s,i)=><td key={i}>{format(s)}</td>)}
        </tr>)}</tbody>
      </table>
      <p>Budget maximal de 10 unités par groupe. Capital fictif de départ de 1 000 unités. Les pertes cumulées additionnent les déficits des groupes perdants. Une perte totale correspond à un retour nul sur tout le groupe.</p>
      <p>La V2 recalcule le risque avec les groupes déjà terminés. Les archives de 2025 et 2026 ont déjà servi à l’analyse. Une perte totale reste possible même si aucune n’a été observée.</p>
      <a download href="/auto-v2.csv">Télécharger tous les groupes (CSV)</a>
    </> : <p>Aucun nouveau groupe disponible pour cette période.</p>)}
  </details>;
}
