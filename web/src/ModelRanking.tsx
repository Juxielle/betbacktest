import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Sparkles } from "lucide-react";
import { modelGroups, modelLabel } from "./prediction/catalog";
import { metaId, sumResults, type Report, type Stats } from "./prediction/ensemble";
import { loadReport } from "./prediction/report";
import "./model-ranking.css";
import { RiskResults } from "./RiskResults";
import { VersionComparison } from "./VersionComparison";

const models = modelGroups.flatMap(group => group.entries.map(entry => ({
  id: entry.id, name: modelLabel(entry.id), family: group.title,
})));
const pct = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });
const money = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const ratio = (x: number, n: number) => n ? pct.format(x / n) : "—";
type Props = { onTest: (id: string) => void };
type GridReport = Report & {ticketCount?: number; processed?: number; totalGroups?: number};
const sizes = [2,5,8,10,15,18,20];

async function loadGrid(count: number, size: number): Promise<GridReport> {
  if (count === 1) return loadReport();
  const response = await fetch(`/model-grid/${count}-${size}.json`, { cache: "no-cache" });
  if (!response.ok) throw Error("Rapport indisponible");
  const data: GridReport = await response.json();
  if (data.ticketCount !== count || data.size !== size || !data.seasons.length) throw Error("Rapport incomplet");
  return data;
}

export default function ModelRanking({ onTest }: Props) {
  const [count,setCount] = useState(2);
  const [size,setSize] = useState(2);
  const result = useQuery({ queryKey: ["model-report",count,size], queryFn: () => loadGrid(count,size),
    placeholderData: previous => count > 1 && previous?.ticketCount ? previous : undefined,
    refetchInterval: count === 1 ? false : 30000, retry: 1 });
  const report = result.data;
  return <>
    <VersionComparison />
    <RiskResults />
    <div className="grid-options">
      <label>Tickets par simulation
        <select value={count} onChange={e => {
          setCount(+e.target.value);
          if (+e.target.value === 1) setSize(2);
        }}>
          {[1,2,4,6,8,10].map(n => <option key={n} value={n}>{n === 1 ? "1 (référence)" : n}</option>)}
        </select>
      </label>
      <label>Matchs par ticket
        <select value={size} disabled={count === 1} onChange={e => setSize(+e.target.value)}>
          {sizes.map(n => <option key={n}>{n}</option>)}
        </select>
      </label>
      {report && count > 1 && <div className="grid-status">
        <span>{report.processed === report.totalGroups ? "Terminé" : "Provisoire"} · {report.processed}/{report.totalGroups} groupes</span>
        <a href="/model-grid/results.csv" download>Toutes les configurations (CSV)</a>
      </div>}
    </div>
    {result.isPlaceholderData && <p>Chargement des performances…</p>}
    {report ? <div hidden={result.isPlaceholderData}><Ranking key={count === 1 ? "reference" : "grid"} report={report} onTest={onTest} /></div> : result.isPending ?
      <p>Chargement des performances…</p> : <p role="alert">Rapport indisponible.
        <button onClick={() => void result.refetch()}>Réessayer</button></p>}
  </>;
}

export function Ranking({ report, onTest }: Props & { report: GridReport }) {
  const [competition, setCompetition] = useState("");
  const [season, setSeason] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("roi");
  const competitions = new Map(report.seasons.map(s => [s.competition, s.label]));
  const available = report.seasons.filter(s => !competition || s.competition === competition);
  const filtered = available.filter(s => !season || s.season === season);
  const matches = filtered.reduce((n, s) => n + s.matches, 0);
  const batches = filtered.reduce((n, s) => n + s.batches, 0);
  const totals = sumResults(filtered);
  const count = report.ticketCount ?? 1;
  const groups = (id: string, field: "covered" | "profitable") => filtered.reduce((sum,s) =>
    sum + ((s.results[id] as Stats & Partial<Record<typeof field, number>> | undefined)?.[field] ?? 0), 0);
  const net = (r: Stats) => r.returned - r.tickets * report.stakeCents;
  const metric = (r: Stats) => {
    if (!r.tickets) return -Infinity;
    if (sort === "wins") return r.won / r.tickets;
    if (sort === "hits") return r.decided ? r.hits / r.decided : -Infinity;
    if (sort === "net") return net(r);
    return net(r) / (r.tickets * report.stakeCents);
  };
  const ranked = models.filter(m => totals[m.id])
    .sort((a, b) => metric(totals[b.id]!) - metric(totals[a.id]!) || a.name.localeCompare(b.name, "fr"));
  const positions = new Map<number, number>();
  const standings = ranked.map((m, index) => {
    const value = metric(totals[m.id]!);
    if (!positions.has(value)) positions.set(value, index + 1);
    return { ...m, rank: totals[m.id]!.tickets ? positions.get(value) : undefined };
  });
  const rows = standings
    .filter(m => normalize(m.name + " " + m.family).includes(normalize(query)));
  const metaRank = standings.find(m => m.id === metaId)?.rank;
  return (
    <section className="model-ranking" aria-label="Modèles">
      <div className="bar">
        <h2>Performances des modèles · sans filtre prudent</h2>
        <span>{matches.toLocaleString("fr-FR")} matchs · {batches} groupe{batches > 1 ? "s" : ""} · {ranked.length} modèles</span>
      </div>
      <div className="ranking-filters">
        <label>Compétition
          <select value={competition} onChange={e => { setCompetition(e.target.value); setSeason(""); }}>
            <option value="">Toutes</option>
            {[...competitions].sort((a,b) => a[1].localeCompare(b[1], "fr"))
              .map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>Saison
          <select value={season} onChange={e => setSeason(e.target.value)}>
            <option value="">Toutes</option>
            {[...new Set(available.map(s => s.season))].sort().reverse().map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>Rechercher
          <input type="search" placeholder="Modèle…" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <label>Classer par
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="roi">ROI</option>
            <option value="wins">Tickets gagnés (%)</option>
            <option value="hits">Paris justes (%)</option>
            <option value="net">Bilan net</option>
          </select>
        </label>
      </div>
      <details className="ranking-method">
        <summary>Protocole du backtest</summary>
        <p>Chaque modèle propose {count} ticket{count > 1 ? "s" : ""} de {report.size} matchs par groupe, avec une mise de {report.stakeCents / 100} unités par ticket.
          Les lots incomplets ou hors limites sont exclus des mises et des résultats.
          Les rencontres de chaque saison sont réparties par ordre chronologique en groupes de 40 matchs maximum.
          Les modèles qui utilisent les résultats passés disposent de 120 matchs antérieurs au maximum dans la saison.</p>
        <p>Les cotes archivées sont communes aux modèles. La moyenne du marché est prioritaire, puis les cotes
          d’ouverture et les autres sources disponibles. Les estimations BETLAB sont exclues.
          Le ROI correspond au bilan net divisé par la mise totale. Les paris remboursés sont exclus du taux de paris justes.</p>
        <p>Le méta-modèle pondère les votes de cinq familles selon leurs résultats globaux et ceux de la compétition
          sur les saisons déjà terminées du test de référence (1 ticket de 2 matchs). Il démarre à poids égaux sans historique.
          Les résultats passés ne garantissent aucun gain futur.</p>
      </details>
      {metaRank && <div className="meta-summary">
        <Sparkles size={19} aria-hidden="true" />
        <div><b>Méta-modèle intelligent</b><div>Rang {metaRank} sur {ranked.length} · ROI {ratio(net(totals[metaId]!), totals[metaId]!.tickets * report.stakeCents)}</div></div>
        <button onClick={() => onTest(metaId)}>Tester</button>
      </div>}
      {!rows.length && <p>Aucun modèle correspondant.</p>}
      <div className="ranking-list">
        {rows.map(({ id, name, family, rank }) => {
          const r = totals[id]!;
          const spent = r.tickets * report.stakeCents;
          return <details key={id}>
            <summary>
              <span className="rank-number">{rank ?? "—"}</span>
              <span className="rank-name">{name}</span>
              <span className="rank-wins">{r.tickets ? <>{r.won}/{r.tickets} gagnés · {ratio(r.won, r.tickets)}</> : "Aucun lot généré"}</span>
              <span className="rank-hits">{ratio(r.hits, r.decided)} justes</span>
              <span className="rank-roi" data-verdict={net(r) > 0 ? "won" : net(r) < 0 ? "lost" : ""}>ROI {ratio(net(r), spent)}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="rank-detail">
              <span>{family}</span>
              <span>{r.tickets - r.won - r.refunded} perdus · {r.refunded} remboursés · Lots non générés {batches - r.tickets/count}</span>
              {count > 1 && r.tickets > 0 && <span>{groups(id,"profitable")}/{r.tickets/count} simulations bénéficiaires · {ratio(groups(id,"covered"),r.tickets/count)} avec au moins un ticket gagnant</span>}
              <span>Misé {money.format(spent / 100)} · Retour {money.format(r.returned / 100)}</span>
              <b>Net {money.format(net(r) / 100)} unités</b>
              <button onClick={() => onTest(id)}>Tester ce modèle</button>
            </div>
          </details>;
        })}
      </div>
    </section>
  );
}
