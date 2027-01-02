import { Star } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { httpClient as api } from "./shared/api/httpClient";
import type { Lab } from "./App";

type Game = Lab["matches"][number];
type League = { id: number; name: string; enabled: boolean; season?: number; synced_at?: string };
type Feed = { today?:string; selected_date?:string|null; days?:{date:string; count:number}[]; leagues: League[]; matches: Game[]; configured: boolean };
type Usage = { used: number; max: number };
type Status = {
  leagues: League[]; pending: number; missing: number; last?: string; error?: string;
  football?: Usage; odds?: Usage; oddsToday?: Usage; review: {fixture_id:number|string; home:string; away:string}[];
};
const phase: Record<string,string> = {
  CHECK:"Résultat à confirmer",LIVE:"En cours",NS:"En attente",TBD:"Horaire à confirmer",FT:"Terminé",AET:"Après prolongation",PEN:"Après tirs au but",
  PST:"Reporté",SUSP:"Suspendu",INT:"Interrompu",CANC:"Annulé",ABD:"Abandonné",AWD:"Décision administrative",
  WO:"Forfait",HT:"Mi-temps","1H":"1re période","2H":"2e période",ET:"Prolongation",P:"Tirs au but"
};
export function SportsLabel({m}: {m: Game}) {
  return [m.competitionName, m.round_label, m.phase==="NS" && m.odds.length ? "" : phase[m.phase??""]??"En cours"].filter(Boolean).join(" · ");
}

function dayLabel(date:string,today:string){
  const offset=(Date.parse(date)-Date.parse(today))/86400000;
  if(offset===0) return "Aujourd’hui";
  if(offset===1) return "Demain";
  if(offset===-1) return "Hier";
  return new Date(date).toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",timeZone:"UTC"});
}

export function Sports({ render,userKey }: {userKey?:string;render:(m:Game)=>ReactNode}) {
  const key="betlab.leagues."+(userKey??"visitor");
  const [favorites,setFavorites]=useState<number[]>(()=>{
    try {return JSON.parse(localStorage.getItem(key)??"[]") as number[];}catch{return [];}
  });
  const [league,select]=useState("");
  const [date,setDate]=useState<string|null>(null);
  const [view,show]=useState("next");
  const feed=useQuery({
    queryKey:["sports",view,date,league,favorites],
    queryFn:async()=> (await api.get("/sports",{params:{view,date:date??"",first_day:date===null?1:0,league:league==="favorites"?"":league,favorites,only_favorites:league==="favorites"?1:0}})).data.data as Feed,
    placeholderData:(previous,query)=>previous && query?.queryKey[1]===view && query.queryKey[3]===league
      ? {...previous,matches:[],selected_date:date} : undefined,
    refetchInterval:30000,
  });
  const games=feed.data?.matches??[];
  const selectedDate=date??feed.data?.selected_date??"";
  const days=feed.data?.days??[];
  const leagues=[...(feed.data?.leagues??[])].sort((a,b)=>Number(favorites.includes(b.id))-Number(favorites.includes(a.id)));
  const starred=favorites.includes(Number(league));
  function toggleFavorite(){
    const next=starred ? favorites.filter(id=>id!==Number(league)) : [...favorites,Number(league)];
    setFavorites(next);
    localStorage.setItem(key,JSON.stringify(next));
  }
  return <>
    <div className="section-tabs sports-views">
      {Object.entries({next:"À venir",current:"En cours / reports",finished:"Terminés"}).map(([key,title])=>
        <button key={key} aria-pressed={view===key} onClick={()=>{if(view!==key){show(key);setDate(null)}}}>{title}</button>)}
    </div>
    <div className="sports-filters">
      <select aria-label="Compétition" value={league} onChange={e=>{select(e.target.value);setDate(null)}}>
        <option value="">Toutes les compétitions</option>
        {favorites.length>0 && <option value="favorites">★ Mes favoris</option>}
        {leagues.map(l=><option key={l.id} value={l.id}>{favorites.includes(l.id)?"★ ":""}{l.name}</option>)}
      </select>
      {Number(league)>0 && <button aria-label={starred?"Retirer des favoris":"Ajouter aux favoris"} aria-pressed={starred} onClick={toggleFavorite}><Star size={16} fill={starred?"currentColor":"none"}/></button>}
      <input type="date" aria-label="Date à Libreville" value={selectedDate} onChange={e=>setDate(e.target.value)}/>
    </div>
    {days.length>0 && <div className="sports-days" role="group" aria-label="Jours de match">
      {days.map(day=><button key={day.date} aria-pressed={selectedDate===day.date}
        onClick={()=>setDate(day.date)}>
        {dayLabel(day.date,feed.data?.today??day.date)} <b>{day.count}</b>
      </button>)}
      <button aria-pressed={!selectedDate} onClick={()=>setDate("")}>Tous</button>
    </div>}
    {feed.isError && <p role="alert">Calendrier indisponible. <button onClick={()=>void feed.refetch()}>Réessayer</button></p>}
    {(feed.isPending || feed.isPlaceholderData) && <p role="status">Chargement des rencontres…</p>}
    {feed.data && !feed.isPlaceholderData && !games.length && <p role="status">{feed.data.configured ? "Aucune rencontre pour cette sélection." : "Le calendrier attend la connexion au fournisseur sportif."}</p>}
    {games.length===100 && <small>100 rencontres affichées · Affinez par date ou compétition.</small>}
    <div className="fixture-grid">{games.map(render)}</div>
  </>;
}

export function SportsAdmin() {
  const status=useQuery({queryKey:["admin-sports"],queryFn:async()=> (await api.get("/admin/sports")).data.data as Status,refetchInterval:60000,retry:false});
  const update=useMutation({mutationFn:(body:object)=>api.post("/admin/sports",body),onSuccess:()=>void status.refetch()});
  const data=status.data;
  if (!data) return null;
  return <section className="panel">
    <h3>Synchronisation sportive</h3>
    <small>API-Football · {data.football?data.football.used+"/"+data.football.max+" par jour":"clé absente"} — The Odds API · {data.odds ? [data.oddsToday && data.oddsToday.used+"/"+data.oddsToday.max+" aujourd’hui", data.odds.used+"/"+data.odds.max+" ce mois"].filter(Boolean).join(" · ") : "désactivée"}</small>
    <p>Dernier cycle · {data.last?data.last+" UTC":"En attente"} · {data.pending} tickets en attente · {data.missing} matchs sans cote sous 24 h</p>
    {data.error && <p>Dernière erreur · {data.error}</p>}
    {data.review.map(m=><p key={m.fixture_id}>Résultat à vérifier · #{m.fixture_id} {m.home} – {m.away}</p>)}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:6}}>
      {data.leagues.map(l=><label key={l.id} title={l.synced_at??""}>
        <input type="checkbox" checked={!!l.enabled} disabled={update.isPending} onChange={e=>update.mutate({league:l.id,enabled:e.target.checked})}/> {l.name} {l.season}
      </label>)}
    </div>
    <button disabled={!data.football || update.isPending} onClick={()=>update.mutate({})}>Actualiser au prochain cycle</button>
    {update.isSuccess && <small> Demande enregistrée</small>}
    {update.isError && <small> Échec de la demande</small>}
  </section>;
}
