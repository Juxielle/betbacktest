import { useEffect, useRef, useState } from "react";
import type { Lab } from "./App";
import type { Result } from "./TicketResults";
import { displayedGames, generate, type Pool } from "./prediction/generate";
import { modelGroups, isForecast, needsHistory } from "./prediction/catalog";
import { runEngine } from "./prediction/runEngine";
import { httpClient as api } from "./shared/api/httpClient";
import { message } from "./shared/api/forms";

function MatchSummary({ matches, eligible }: { matches: Lab["matches"]; eligible: number }) {
  if (!matches.length) return null;
  const competitions = new Set(matches.map(m => m.competitionName).filter(Boolean));
  const rows = matches.map(m => {
    const prices = ["1", "X", "2"].map(code => m.odds.find(q => q.selection === code));
    const sources = [...new Set(prices.map(q => q?.provider).filter(Boolean))];
    const round = m.round_label?.split(" · Groupe ")[0] ??
      (m.playoff ? "Barrage" : m.day ? "J" + m.day : "");
    return {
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
    <div className="model-matches">
      <b>{matches.length} {matches.length === 1 ? "match sélectionné" : "matchs sélectionnés"}</b>
      {eligible < matches.length && " · " + eligible + " avec cotes 1X2"}
      {summary && " · " + summary}
    </div>
  );
}

export function ModelDialog({ matches, training, wallet, verified, close, complete }: {
  matches: Lab["matches"];
  training: boolean;
  wallet?: Lab["portfolios"][number];
  verified: boolean;
  close: () => void;
  complete: (results: Result[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState("market");
  const [risk, setRisk] = useState(50);
  const v15 = mode.startsWith("v15-");
  const maxCount = isForecast(mode) ? 50 : v15 ? 20 : 30;
  const [count, setCount] = useState("1");
  const [games] = useState(() => displayedGames(matches));
  const maxSize = Math.min(games.length, 20);
  const [size, setSize] = useState(String(Math.min(3, maxSize || 1)));
  const [stake, setStake] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef<{ key: string; mutations: unknown[] } | null>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const total = Math.round(Number(stake) * 100) * Number(count);
  const warning = !wallet ? "Définissez d’abord votre solde fictif."
    : !verified ? "Confirmez votre adresse e-mail pour jouer."
    : !matches.length ? "Affichez des matchs dans l’onglet Matchs avant de jouer."
    : !games.length ? "Aucun match affiché ne dispose des trois cotes 1X2."
    : v15 && Number(size) < 2 ? "V15 requiert au moins deux matchs par ticket."
    : Number(count) > maxCount ? "Ce modèle accepte jusqu’à " + maxCount + " tickets."
    : Number(size) > maxSize ? "Maximum de " + maxSize + " match(s) par ticket."
    : total > Math.round(Number(wallet.available_balance) * 100) ? "Solde fictif insuffisant."
    : "";

  async function play() {
    if (!wallet || warning || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!retry.current) {
        const history: Pool["history"] = !needsHistory(mode) || !training ? []
          : (await api.get("/training/model-history", {
              params: { before: games[0]!.date.slice(0, 10) },
            })).data.data;
        const pool = { matches: games, history };
        const tickets = isForecast(mode)
          ? generate(pool, mode, Number(count), Number(size))
          : await runEngine({ ...pool, model: mode, count: Number(count), size: Number(size), stake: Number(stake), risk });
        retry.current = {
          key: crypto.randomUUID(),
          mutations: tickets.map(selections => ({
            client_mutation_id: crypto.randomUUID(),
            portfolio_id: wallet.uuid,
            stake: Number(stake).toFixed(2),
            selections, instant: true, training, prediction_model: mode,
          })),
        };
      }
      const { key, mutations } = retry.current;
      const response = await api.post("/sync", { mutations }, {
        headers: { "Idempotency-Key": key },
      });
      const results: Result[] = response.data.data.results;
      if (results.length !== mutations.length) throw Error("Réponse incomplète. Réessayez.");
      complete(results);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="top-up model-dialog" aria-labelledby="model-title"
      onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
      <form className="panel" onChange={() => { retry.current = null; setError(""); }}
        onSubmit={e => { e.preventDefault(); void play(); }}>
        <div>
          <h2 id="model-title">Jouer avec un modèle</h2>
          <MatchSummary matches={matches} eligible={games.length} />
        </div>
        <div className="model-fields">
          <label>Modèle de prédiction
            <select disabled={busy} value={mode} onChange={e => setMode(e.target.value)}>
              {modelGroups.map(group => (
                <optgroup key={group.title} label={group.title}>
                  {group.entries.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label>Nombre de tickets à générer
            <input required disabled={busy} type="number" min="1" max={maxCount} value={count} onChange={e => setCount(e.target.value)} />
          </label>
          <label>Nombre de matchs par ticket
            <input required disabled={busy} type="number" min="1" max={maxSize || 1} value={size} onChange={e => setSize(e.target.value)} />
          </label>
          <label>Montant de la mise par ticket {wallet && "("+wallet.currency+")"}
            <input required disabled={busy} type="number" min="0.01" max="999999999.99" step="0.01" value={stake} onChange={e => setStake(e.target.value)} />
          </label>
        </div>
        {mode === "v15-3" && (
          <label>Risque · {risk} %
            <input type="range" min="0" max="100" disabled={busy} value={risk} onChange={e => setRisk(Number(e.target.value))} />
          </label>
        )}
        {(warning || error) && <p role="alert">{warning || error}</p>}
        <div className="switches">
          {wallet && <strong>Mise totale · {(total / 100).toFixed(2)} {wallet.currency}</strong>}
          <button type="button" disabled={busy} onClick={close}>Annuler</button>
          <button className="primary" disabled={busy || !!warning}>{busy ? "Génération…" : "Générer"}</button>
        </div>
      </form>
    </dialog>
  );
}
