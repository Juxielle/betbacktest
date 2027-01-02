import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Lab } from "./App";
import type { Result } from "./TicketResults";
import { displayedGames, type Pool } from "./prediction/generate";
import { modelGroups, modelLabel, isForecast, needsHistory } from "./prediction/catalog";
import { initialExperts, metaId, selectExperts } from "./prediction/ensemble";
import { loadReport } from "./prediction/report";
import { runEngine } from "./prediction/runEngine";
import { protectedTest } from "./prediction/protectedTest";
import { prudent } from "./prediction/prudence";
import type { ModelTestRequest } from "./prediction/request";
import { automaticGoals, type AutomaticGoal } from "./prediction/options";
import { httpClient as api } from "./shared/api/httpClient";
import { message } from "./shared/api/forms";
import { useModelScores, performanceText, versionScores } from "./useModelScores";
import { oddsText } from "./markets";
import { MobileModelPicker } from "./MobileModelPicker";
import { useMobile } from "./useMobile";

export function MatchSummary({ matches, eligible }: { matches: Lab["matches"]; eligible: number }) {
  if (!matches.length) return null;
  const competitions = new Set(matches.map(m => m.competitionName).filter(Boolean));
  const rows = matches.map(m => {
    const prices = ["1", "X", "2"].map(code => m.odds.find(q => q.selection === code));
    const sources = [...new Set(m.odds.map(q => q.provider).filter(Boolean))];
    const round = m.round_label?.split(" · Groupe ")[0] ??
      (m.playoff ? "Barrage" : m.day ? "J" + m.day : "");
    return {
      id: m.uuid,
      teams: m.home + " – " + m.away,
      odds: [prices.every(Boolean) && "1X2 · " + prices.map(q => oddsText(q!.odds)).join(" / "),
        m.odds.length + (m.odds.length === 1 ? " cote" : " cotes")].filter(Boolean).join(" · "),
      date: m.kickoff_at.slice(0, 10).split("-").reverse().join("/"),
      context: [m.competitionName, m.season, round].filter(Boolean).join(" · "),
      source: sources.join(" / "),
    };
  });
  const dates = [...new Set(rows.map(row => row.date))];
  const contexts = new Set(rows.map(row => row.context));
  const sources = new Set(rows.map(row => row.source));
  const summary = [
    contexts.size === 1 ? rows[0]?.context : competitions.size > 1 ? competitions.size + " compétitions" : "",
    dates.length === 1 ? dates[0] : "",
    sources.size === 1 ? rows[0]?.source : "Sources multiples",
  ].filter(Boolean).join(" · ");
  return (
    <details className="model-matches">
      <summary>
        <b>{matches.length} {matches.length === 1 ? "match sélectionné" : "matchs sélectionnés"}</b>
        {eligible < matches.length && " · " + eligible + " avec cotes disponibles"}
        {summary && " · " + summary}
      </summary>
      <ul aria-label="Matchs sélectionnés" tabIndex={0}>
        {rows.map(row => {
          const info = [dates.length > 1 && row.date, contexts.size > 1 && row.context,
            sources.size > 1 && row.source].filter(Boolean).join(" · ");
          return (
            <li key={row.id}>
              <span>{row.teams}</span>
              <span>{row.odds}</span>
              {info && <span>{info}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

type PlayProps = {
  singlesOnly?: boolean;
  matches: Lab["matches"];
  training: boolean;
  wallet?: Lab["portfolios"][number];
  verified: boolean;
  close: () => void;
  complete: (results: Result[]) => void;
  test?: never;
};
type TestProps = {
  guard: (request: ModelTestRequest) => Promise<void>;
  initialModel?: string;
  matches: Lab["matches"];
  currency: string;
  training: true;
  test: (mode: string, tickets: string[][], stake: string | string[], goal: AutomaticGoal) => Promise<void>;
};

export function GoalField({ goal, busy, onChange, hasDescription=true }: {
  hasDescription?: boolean;
  goal: AutomaticGoal; busy: boolean; onChange: (goal: AutomaticGoal) => void;
}) {
  return <label className="goal-field">Objectif
    <select value={goal} disabled={busy} aria-describedby={hasDescription && automaticGoals[goal][1] ? "goal-description" : undefined}
      onChange={e => onChange(e.target.value as AutomaticGoal)}>
      {Object.entries(automaticGoals).map(([id, [label]]) => (
        <option key={id} value={id}>{label}</option>
      ))}
    </select>
  </label>;
}

export function ModelDialog(props: PlayProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="top-up model-dialog" aria-labelledby="model-title"
      onCancel={e => {
        e.preventDefault();
        if (!dialog.current?.querySelector('[aria-busy="true"]')) props.close();
      }}>
      <ModelForm {...props} />
    </dialog>
  );
}

export function ModelForm(props: PlayProps | TestProps) {
  const mobile = useMobile();
  const { matches, training } = props;
  const wallet = props.test ? undefined : props.wallet;
  const currency = props.test ? props.currency : wallet?.currency;
  const { scores: sessionScores } = useModelScores();
  const [mode, setMode] = useState(props.test ? props.initialModel ?? "market" : "market");
  const [risk, setRisk] = useState(50);
  const v15 = mode.startsWith("v15-");
  const maxCount = isForecast(mode) ? 50 : v15 ? 20 : 30;
  const [goal, setGoal] = useState<AutomaticGoal>(props.test ? "auto" : "coverage");
  const scores=versionScores(sessionScores,goal==="v2");
  function chooseModel(id:string) {
    if (id!==metaId && goal==="v2") setGoal("auto");
    setMode(id);
  }
  const [count, setCount] = useState("");
  const games = displayedGames(matches);
  const report = useQuery({ queryKey: ["model-report"], queryFn: loadReport,
    enabled: mode === metaId, staleTime: Infinity });
  const experts = mode === metaId && report.data && games[0] ? selectExperts(report.data, games[0].date,
    [...new Set(matches.map(m => m.competitionName ?? ""))]) : undefined;
  const loadingExperts = mode === metaId && !experts;
  const instant = training || matches.every(m => m.data_origin === "synthetic_dev");
  const singlesOnly = !props.test && !instant && props.singlesOnly;
  const maxSize = Math.min(games.length, singlesOnly ? 1 : 20);
  const [size, setSize] = useState("");
  const [stake, setStake] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ key: string; mutations: unknown[]; cost: number }>();
  const [custom, setCustom] = useState(false);
  const [changes, setChanges] = useState<Record<number, { size?: string; stake?: string }>>({});
  const quantity = Number(count);
  const autoCount = count === "";
  const validCount = autoCount || (Number.isInteger(quantity) && quantity > 0 && quantity <= maxCount);
  const individual = custom && quantity > 1;
  const rows = Array.from({ length: validCount ? quantity : 0 }, (_, index) => ({
    size, stake, ...(individual ? changes[index] : {}),
  }));
  const balance = Math.round(Number(wallet?.available_balance) * 100);
  const total = autoCount ? Math.round(Number(stake) * 100) : rows.reduce((sum, row) => sum + Math.round(Number(row.stake) * 100), 0);
  const sizes = individual ? rows.map(row => row.size) : [size];
  const missingStake = individual ? rows.some(row => !(Number(row.stake) > 0)) : !(Number(stake) > 0);
  function edit(index: number, field: "size" | "stake", value: string) {
    setChanges(previous => ({ ...previous, [index]: { ...previous[index], [field]: value } }));
  }
  const warning = !props.test && !wallet ? "Définissez d’abord votre solde fictif."
    : !props.test && !props.verified ? "Confirmez votre adresse e-mail pour jouer."
    : !matches.length ? "Aucun match disponible pour cette sélection."
    : !games.length ? "Aucune cote disponible sur les matchs affichés."
    : v15 && (maxSize < 2 || sizes.some(s => s !== "" && Number(s) < 2)) ? "V15 requiert au moins deux matchs par ticket."
    : Number(count) > maxCount ? "Ce modèle accepte jusqu’à " + maxCount + " tickets."
    : sizes.some(s => Number(s) > maxSize) ? "Maximum de " + maxSize + " match(s) par ticket."
    : wallet && (pending?.cost ?? total) > balance ? "Solde fictif insuffisant."
    : "";

  async function play() {
    if (!validCount || missingStake || warning || busy || loadingExperts) return;
    setBusy(true);
    setError("");
    try {
      let batch = pending;
      if (!batch) {
        const history: Pool["history"] = !needsHistory(mode) ? []
          : !training ? (await api.get("/sports/history")).data.data
          : (await api.get("/training/model-history", {
              params: { before: games[0]!.date.slice(0, 10) },
            })).data.data;
        const ticketSize = (value: string) => value ? Number(value) : singlesOnly ? 1 : undefined;
        const request: ModelTestRequest = {
          matches: games, history, experts, model: mode, goal, risk,
          count: autoCount ? undefined : quantity, size: ticketSize(size),
          stake: Number(stake), rows: individual ? rows.map(row => ({
            size: ticketSize(row.size), stake: Number(row.stake),
          })) : undefined,
        };
        if (props.test) {
          if (prudent(goal)) return await props.guard(request);
          const planned = await runEngine(request);
          await props.test(mode, planned, individual ? rows.map(row => Number(row.stake).toFixed(2))
            : Number(stake).toFixed(2), goal);
          return;
        }
        if (!wallet) return;
        request.live = true;
        if (autoCount) request.maxTickets = Math.min(maxCount, Math.floor(balance / total));
        let tickets: string[][];
        if (prudent(goal)) {
          const labels = [...new Set(matches.map(m => m.competitionName ?? ""))];
          const decision = await protectedTest(request, labels, balance / 100);
          if (decision.exploratory || !decision.tickets.length)
            throw Error("Aucune mise · " + (decision.reason ?? "Critères de l’objectif non atteints."));
          tickets = decision.tickets;
        } else {
          tickets = await runEngine(request);
        }
        if (!tickets.length || tickets.length > maxCount || (!autoCount && tickets.length !== quantity)
          || tickets.some((ticket, i) => {
            const expected = individual ? request.rows![i]!.size : request.size;
            return !ticket.length || ticket.length > maxSize || (expected && ticket.length !== expected);
          })) throw Error("Le lot proposé ne respecte pas les paramètres saisis.");
        const stakes = tickets.map((_, i) => (request.rows?.[i]?.stake ?? request.stake).toFixed(2));
        const cost = autoCount ? total * tickets.length : total;
        if (cost > balance) throw Error("Solde fictif insuffisant.");
        batch = {
          key: crypto.randomUUID(), cost,
          mutations: tickets.map((selections, index) => ({
            client_mutation_id: crypto.randomUUID(),
            portfolio_id: wallet.uuid,
            stake: stakes[index]!,
            selections, instant, training, prediction_model: mode,
          })),
        };
        setPending(batch);
        if (autoCount) return;
      }
      if (props.test) return;
      const { key, mutations } = batch;
      const response = await api.post("/sync", { mutations }, {
        headers: { "Idempotency-Key": key },
      });
      const results: Result[] = response.data.data.results;
      if (results.length !== mutations.length) throw Error("Réponse incomplète. Réessayez.");
      props.complete(results);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
      <form className="panel" aria-busy={busy} onChange={() => { setPending(undefined); setError(""); }}
        onSubmit={e => { e.preventDefault(); void play(); }}>
        <div>
          {!props.test && <h2 id="model-title">Jouer avec un modèle</h2>}
          <MatchSummary matches={matches} eligible={games.length} />
        </div>
        <div className={individual ? "model-fields individual" : "model-fields"}>
          {mobile ? (
            <MobileModelPicker mode={mode} v2={goal==="v2"} disabled={busy} choose={id => {
              setPending(undefined);
              setError("");
              chooseModel(id);
            }} />
          ) : <label>Modèle de prédiction
            <select disabled={busy} value={mode} onChange={e => chooseModel(e.target.value)}>
              {modelGroups.map(group => (
                <optgroup key={group.title} label={group.title}>
                  {group.entries.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}{scores[id] && " · " + performanceText(scores[id])}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>}
          <GoalField hasDescription={!!props.test} goal={goal} busy={busy} onChange={value => {
            if (value === "v2") setMode(metaId);
            setGoal(value);
          }} />
          <label>{mobile ? "Tickets" : "Nombre de tickets à générer"}
            <input placeholder="Auto"
              disabled={busy} type="number" min="1" max={maxCount} value={count} onChange={e => setCount(e.target.value)} />
          </label>
          {!individual && <>
          <label>{mobile ? "Matchs / ticket" : "Nombre de matchs par ticket"}
            <input placeholder="Auto"
              disabled={busy} type="number" min={v15 ? 2 : 1} max={maxSize || 1} value={size} onChange={e => setSize(e.target.value)} />
          </label>
          <label>{mobile ? "Mise / ticket" : "Montant de la mise par ticket"} {currency && "("+currency+")"}
            <input required disabled={busy} type="number" min="0.01" max="999999999.99" step="0.01" value={stake} onChange={e => setStake(e.target.value)} />
          </label>
          </>}
        </div>
        {experts && !prudent(goal) && <details className="model-matches">
          <summary>{experts.length} modèles consultés · {experts === initialExperts ? "poids égaux" : "pondération historique"}</summary>
          <ul>{experts.map(expert => (
            <li key={expert.id}>
              <span>{modelLabel(expert.id)}</span>
              <span>{Math.round(100 * expert.weight / experts.reduce((sum, item) => sum + item.weight, 0))} %</span>
            </li>
          ))}</ul>
        </details>}
        {loadingExperts && games.length > 0 && (report.isError ?
          <p role="alert">Historique indisponible. <button type="button" onClick={() => void report.refetch()}>Réessayer</button></p>
          : <small>Analyse des performances…</small>)}
        {props.test && automaticGoals[goal][1] && <small id="goal-description">{goal === "protect"
          ? "Privilégie les scénarios qui récupèrent la mise totale, sans modifier les mises saisies."
          : automaticGoals[goal][1]}</small>}
        {quantity > 1 && <label className="individual-toggle">
          <input type="checkbox" disabled={busy} checked={custom} onChange={e => setCustom(e.target.checked)} />
          Personnaliser par ticket
        </label>}
        {individual && validCount && (
          <div className="model-fields ticket-settings">
            <span>Ticket</span><span>Matchs</span><span>Mise {currency && "(" + currency + ")"}</span>
            {rows.map((row, i) => (
              <div key={i}>
                <b>#{i + 1}</b>
                <input aria-label={"Matchs du ticket " + (i + 1)} disabled={busy} type="number"
                  placeholder="Auto"
                  min={v15 ? 2 : 1} max={maxSize || 1} value={row.size} onChange={e => edit(i, "size", e.target.value)} />
                <input aria-label={"Mise du ticket " + (i + 1)} required disabled={busy} type="number"
                  min="0.01" max="999999999.99" step="0.01" value={row.stake} onChange={e => edit(i, "stake", e.target.value)} />
              </div>
            ))}
          </div>
        )}
        {mode === "v15-3" && (
          <label>Risque · {risk} %
            <input type="range" min="0" max="100" disabled={busy} value={risk} onChange={e => setRisk(Number(e.target.value))} />
          </label>
        )}
        {(warning || error) && <p role="alert">{warning || error}</p>}
        <div className="switches">
          {autoCount && pending && <strong>{pending.mutations.length} ticket{pending.mutations.length > 1 ? "s" : ""} · Mise totale · {(pending.cost / 100).toFixed(2)} {currency}</strong>}
          {currency && !autoCount && !missingStake && <strong>Mise totale · {(total / 100).toFixed(2)} {currency}</strong>}
          {!props.test && <button type="button" disabled={busy} onClick={props.close}>Annuler</button>}
          <button className="primary" disabled={busy || loadingExperts || !validCount || missingStake || !!warning}>{busy ? (pending ? "Validation…" : "Génération…") : pending && autoCount ? "Valider" : "Générer"}</button>
        </div>
      </form>
  );
}
