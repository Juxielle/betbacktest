import { useEffect, useRef, useState } from "react";
import type { Lab } from "./App";
import { TrainingMatches } from "./TrainingMatches";
import { MatchSummary, ModelForm } from "./ModelDialog";
import { displayedGames } from "./prediction/generate";
import { runEngine } from "./prediction/runEngine";
import { automaticGoals, type AutomaticGoal } from "./prediction/options";
import { modelLabel } from "./prediction/catalog";
import { message } from "./shared/api/forms";
import { useMobile } from "./useMobile";
import { SimulationResults, type Leg, type Result } from "./TicketResults";
import { useModelScores } from "./useModelScores";
import { httpClient as api } from "./shared/api/httpClient";

type Outcome = { legs: Leg[]; total_odds: string; payout: string; status: string };

type TestProps = { currency: string; automatic: boolean };
type Selection = { matches: Lab["matches"]; currency: string };
type Evaluate = (mode: string, tickets: string[][], stake: string | string[], goal?: AutomaticGoal) => Promise<void>;

function AutomaticForm({ matches, currency, test }: Selection & { test: Evaluate }) {
  const [budget, setBudget] = useState("10");
  const [goal, setGoal] = useState<AutomaticGoal>("auto");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const games = displayedGames(matches);
  async function generate() {
    if (busy || !games.length) return;
    setBusy(true);
    setError("");
    try {
      const plan = await runEngine({ matches: games, budget: Number(budget), goal });
      await test(plan.model, plan.tickets, plan.stakes, goal);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel" aria-busy={busy} onSubmit={e => { e.preventDefault(); void generate(); }}>
      <MatchSummary matches={matches} eligible={games.length} />
      <div className="auto-budget">
        <label>Objectif
          <select value={goal} disabled={busy} aria-describedby="goal-description"
            onChange={e => { setGoal(e.target.value as AutomaticGoal); setError(""); }}>
            {Object.entries(automaticGoals).map(([id, [label]]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label>Mise totale ({currency})
          <input required type="number" min="0.01" max="999999999.99" step="0.01"
            value={budget} disabled={busy} onChange={e => { setBudget(e.target.value); setError(""); }} />
        </label>
        <button className="primary" disabled={busy || !games.length}>{busy ? "Calcul…" : "Générer"}</button>
      </div>
      <small id="goal-description">{automaticGoals[goal][1]}</small>
      {!games.length && <p role="alert">Aucun match avec les trois cotes 1X2.</p>}
      {games.length === 1 && <small>Un seul match disponible · ticket simple avec le modèle Marché.</small>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function TestRun({ matches, currency, automatic }: Selection & TestProps) {
  const { add } = useModelScores();
  const [results, setResults] = useState<Result[]>([]);
  const [choice, setChoice] = useState("");
  const mobile = useMobile();
  const output = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (results.length && mobile) output.current?.scrollIntoView({ block: "start" });
  }, [results, mobile]);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function test(mode: string, tickets: string[][], stake: string | string[], goal: AutomaticGoal = "auto") {
    if (!active.current) return;
    const stakes = Array.isArray(stake) ? stake : tickets.map(() => stake);
    const response = await api.post<{ data: Outcome[] }>("/training/model-test",
      Array.isArray(stake) ? { tickets, stakes } : { tickets, stake }, { timeout: 45000 });
    if (!active.current) return;
    const outcomes = response.data.data;
    if (outcomes.length !== tickets.length) throw Error("Réponse incomplète. Réessayez.");
    if (automatic) {
      const sizes = [...new Set(tickets.map(ticket => ticket.length))].sort((a, b) => a - b);
      setChoice(modelLabel(mode) + " · " + tickets.length + (tickets.length > 1 ? " tickets" : " ticket") +
        " · " + sizes.join(", ") + (sizes.at(-1) === 1 ? " match" : " matchs") + " par ticket · " + automaticGoals[goal][0]);
    }
    setResults(outcomes.map(({ legs, ...outcome }, index) => ({
      ticket: {
        ...outcome, stake: stakes[index]!, currency, portfolio_name: "Test non enregistré",
        selections: JSON.stringify(legs.map(leg => ({ ...leg, prediction_model: mode }))),
      },
    })));
    add(mode, {
      count: tickets.length,
      won: outcomes.filter(row => row.status === "won").length,
      picks: outcomes.reduce((sum, row) => sum + row.legs.length, 0),
      correct: outcomes.reduce((sum, row) => sum + row.legs.filter(leg => leg.verdict === "won").length, 0),
      staked: stakes.reduce((sum, amount) => sum + Math.round(Number(amount) * 100), 0),
      returned: outcomes.reduce((sum, row) => sum + Math.round(Number(row.payout) * 100), 0),
    });
  }
  return (
    <>
      <div className="model-dialog">
        {automatic
          ? <AutomaticForm matches={matches} currency={currency} test={test} />
          : <ModelForm matches={matches} training currency={currency} test={test} />}
      </div>
      {results.length > 0 && (
        <div ref={output} className="test-output">
          {automatic && <div className="model-badge">Modèle retenu · {choice}</div>}
          <SimulationResults results={results} onReset={() => setResults([])} />
        </div>
      )}
    </>
  );
}

export function ModelTests({ currency, automatic }: TestProps) {
  return (
    <section className="model-tests" aria-label={automatic ? "Tests Automatiques" : "Tests Modèles"}>
      <TrainingMatches renderPool={(matches, filter) => (
        <TestRun key={String(automatic) + filter} matches={matches} currency={currency} automatic={automatic} />
      )} />
    </section>
  );
}
