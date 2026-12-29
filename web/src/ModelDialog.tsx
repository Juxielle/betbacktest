import { useEffect, useRef, useState } from "react";
import type { Lab } from "./App";
import type { Result } from "./TicketResults";
import { displayedGames, generate, type Pool } from "./prediction/generate";
import { modelGroups, isForecast, needsHistory } from "./prediction/catalog";
import { runEngine } from "./prediction/runEngine";
import { httpClient as api } from "./shared/api/httpClient";
import { message } from "./shared/api/forms";
import { useModelScores, performanceText } from "./useModelScores";
import { oddsText } from "./markets";
import { MobileModelPicker } from "./MobileModelPicker";
import { useMobile } from "./useMobile";

export function MatchSummary({ matches, eligible }: { matches: Lab["matches"]; eligible: number }) {
  if (!matches.length) return null;
  const competitions = new Set(matches.map(m => m.competitionName).filter(Boolean));
  const rows = matches.map(m => {
    const prices = ["1", "X", "2"].map(code => m.odds.find(q => q.selection === code));
    const sources = [...new Set(prices.map(q => q?.provider).filter(Boolean))];
    const round = m.round_label?.split(" · Groupe ")[0] ??
      (m.playoff ? "Barrage" : m.day ? "J" + m.day : "");
    return {
      id: m.uuid,
      teams: m.home + " – " + m.away,
      odds: prices.map(q => q ? oddsText(q.odds) : "—").join(" / "),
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
        {eligible < matches.length && " · " + eligible + " avec cotes 1X2"}
        {summary && " · " + summary}
      </summary>
      <ul aria-label="Matchs sélectionnés" tabIndex={0}>
        {rows.map(row => {
          const info = [dates.length > 1 && row.date, contexts.size > 1 && row.context,
            sources.size > 1 && row.source].filter(Boolean).join(" · ");
          return (
            <li key={row.id}>
              <span>{row.teams}</span>
              <span>1X2 · {row.odds}</span>
              {info && <span>{info}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

type PlayProps = {
  matches: Lab["matches"];
  training: boolean;
  wallet?: Lab["portfolios"][number];
  verified: boolean;
  close: () => void;
  complete: (results: Result[]) => void;
  test?: never;
};
type TestProps = {
  matches: Lab["matches"];
  currency: string;
  training: true;
  test: (mode: string, tickets: string[][], stake: string | string[]) => Promise<void>;
};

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
  const { scores } = useModelScores();
  const [mode, setMode] = useState("market");
  const [risk, setRisk] = useState(50);
  const v15 = mode.startsWith("v15-");
  const maxCount = isForecast(mode) ? 50 : v15 ? 20 : 30;
  const [count, setCount] = useState("1");
  const games = displayedGames(matches);
  const maxSize = Math.min(games.length, 20);
  const [size, setSize] = useState(String(Math.min(3, maxSize || 1)));
  const [stake, setStake] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef<{ key: string; mutations: unknown[] } | null>(null);
  const [custom, setCustom] = useState(false);
  const [changes, setChanges] = useState<Record<number, { size?: string; stake?: string }>>({});
  const quantity = Number(count);
  const validCount = Number.isInteger(quantity) && quantity > 0 && quantity <= maxCount;
  const individual = custom && quantity > 1;
  const rows = Array.from({ length: validCount ? quantity : 0 }, (_, index) => ({
    size, stake, ...(individual ? changes[index] : {}),
  }));
  const total = rows.reduce((sum, row) => sum + Math.round(Number(row.stake) * 100), 0);
  function edit(index: number, field: "size" | "stake", value: string) {
    setChanges(previous => ({ ...previous, [index]: { ...previous[index], [field]: value } }));
  }
  const warning = !props.test && !wallet ? "Définissez d’abord votre solde fictif."
    : !props.test && !props.verified ? "Confirmez votre adresse e-mail pour jouer."
    : !matches.length ? "Aucun match disponible pour cette sélection."
    : !games.length ? "Aucun match affiché ne dispose des trois cotes 1X2."
    : v15 && rows.some(row => Number(row.size) < 2) ? "V15 requiert au moins deux matchs par ticket."
    : Number(count) > maxCount ? "Ce modèle accepte jusqu’à " + maxCount + " tickets."
    : rows.some(row => Number(row.size) > maxSize) ? "Maximum de " + maxSize + " match(s) par ticket."
    : wallet && total > Math.round(Number(wallet.available_balance) * 100) ? "Solde fictif insuffisant."
    : "";

  async function play() {
    if (!validCount || warning || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!retry.current) {
        const history: Pool["history"] = !needsHistory(mode) || !training ? []
          : (await api.get("/training/model-history", {
              params: { before: games[0]!.date.slice(0, 10) },
            })).data.data;
        const pool = { matches: games, history };
        const tickets: string[][] = [];
        const stakes = rows.map(row => Number(row.stake).toFixed(2));
        // Generate equal lengths together so models can diversify their selections.
        const groups = new Map<number, number[]>();
        rows.forEach((row, index) => {
          const length = Number(row.size);
          if (!groups.has(length)) groups.set(length, []);
          groups.get(length)!.push(index);
        });
        for (const [length, indices] of groups) {
          const generated = isForecast(mode)
            ? generate(pool, mode, indices.length, length)
            : await runEngine({ ...pool, model: mode, count: indices.length, size: length,
                stake: Number(stakes[indices[0]!]), risk });
          if (generated.length !== indices.length) throw Error("Nombre de tickets générés insuffisant.");
          indices.forEach((index, i) => { tickets[index] = generated[i]!; });
        }
        if (props.test) {
          await props.test(mode, tickets, individual ? stakes : stakes[0]!);
          return;
        }
        if (!wallet) return;
        retry.current = {
          key: crypto.randomUUID(),
          mutations: tickets.map((selections, index) => ({
            client_mutation_id: crypto.randomUUID(),
            portfolio_id: wallet.uuid,
            stake: stakes[index]!,
            selections, instant: true, training, prediction_model: mode,
          })),
        };
      }
      if (props.test) return;
      const { key, mutations } = retry.current;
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
      <form className="panel" aria-busy={busy} onChange={() => { retry.current = null; setError(""); }}
        onSubmit={e => { e.preventDefault(); void play(); }}>
        <div>
          {!props.test && <h2 id="model-title">Jouer avec un modèle</h2>}
          <MatchSummary matches={matches} eligible={games.length} />
        </div>
        <div className={individual ? "model-fields individual" : "model-fields"}>
          {mobile ? (
            <MobileModelPicker mode={mode} disabled={busy} choose={id => {
              retry.current = null;
              setError("");
              setMode(id);
            }} />
          ) : <label>Modèle de prédiction
            <select disabled={busy} value={mode} onChange={e => setMode(e.target.value)}>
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
          <label>{mobile ? "Tickets" : "Nombre de tickets à générer"}
            <input required disabled={busy} type="number" min="1" max={maxCount} value={count} onChange={e => setCount(e.target.value)} />
          </label>
          {!individual && <>
          <label>{mobile ? "Matchs / ticket" : "Nombre de matchs par ticket"}
            <input required disabled={busy} type="number" min="1" max={maxSize || 1} value={size} onChange={e => setSize(e.target.value)} />
          </label>
          <label>{mobile ? "Mise / ticket" : "Montant de la mise par ticket"} {currency && "("+currency+")"}
            <input required disabled={busy} type="number" min="0.01" max="999999999.99" step="0.01" value={stake} onChange={e => setStake(e.target.value)} />
          </label>
          </>}
        </div>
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
                <input aria-label={"Matchs du ticket " + (i + 1)} required disabled={busy} type="number"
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
          {currency && <strong>Mise totale · {(total / 100).toFixed(2)} {currency}</strong>}
          {!props.test && <button type="button" disabled={busy} onClick={props.close}>Annuler</button>}
          <button className="primary" disabled={busy || !validCount || !!warning}>{busy ? "Génération…" : "Générer"}</button>
        </div>
      </form>
  );
}
