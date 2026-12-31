import { useEffect, useRef, useState } from "react";
import type { Lab } from "./App";
import { TrainingMatches } from "./TrainingMatches";
import { GoalField, MatchSummary, ModelForm } from "./ModelDialog";
import { displayedGames } from "./prediction/generate";
import { runEngine } from "./prediction/runEngine";
import { protectedTest } from "./prediction/protectedTest";
import { prudent } from "./prediction/prudence";
import type { AutomaticRequest, ModelTestRequest } from "./prediction/request";
import { automaticGoals, type AutomaticGoal } from "./prediction/options";
import { modelLabel } from "./prediction/catalog";
import { message } from "./shared/api/forms";
import { useMobile } from "./useMobile";
import { SimulationResults, type Leg, type Result } from "./TicketResults";
import { useModelScores } from "./useModelScores";
import { httpClient as api } from "./shared/api/httpClient";

type Outcome = { legs: Leg[]; total_odds: string; payout: string; status: string };

type TestProps = { currency: string; automatic: boolean; initialModel?: string };
type Selection = { matches: Lab["matches"]; currency: string };
type Evaluate = (mode: string, tickets: string[][], stake: string | string[], goal?: AutomaticGoal) => Promise<void>;

type Guard = (request: AutomaticRequest | ModelTestRequest) => Promise<void>;
function AutomaticForm({ matches, currency, test, guard }: Selection & { test: Evaluate; guard: Guard }) {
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
      if (prudent(goal)) {
        await guard({ matches: games, budget: Number(budget), goal });
        return;
      }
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
        <GoalField allowV2 goal={goal} busy={busy} onChange={value => { setGoal(value); setError(""); }} />
        <label>{prudent(goal) ? "Budget maximal" : "Mise totale"} ({currency})
          <input required type="number" min="0.01" max="999999999.99" step="0.01"
            value={budget} disabled={busy} onChange={e => { setBudget(e.target.value); setError(""); }} />
        </label>
        <button className="primary" disabled={busy || !games.length}>{busy ? "Calcul…" : "Générer"}</button>
      </div>
      {automaticGoals[goal][1] && <small id="goal-description">{automaticGoals[goal][1]}</small>}
      {!games.length && <p role="alert">Aucune cote disponible sur les matchs affichés.</p>}
      {games.length === 1 && !prudent(goal) && <small>Un seul match disponible · ticket simple avec le modèle Marché.</small>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

type Limits = { limit: number; record: (loss: number) => void };
function TestRun({ matches, currency, automatic, initialModel, limit, record }: Selection & TestProps & Limits) {
  const { add } = useModelScores();
  const [results, setResults] = useState<Result[]>([]);
  const [choice, setChoice] = useState("");
  const [notice,setNotice] = useState("");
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

  async function guard(request: AutomaticRequest | ModelTestRequest) {
    setNotice("");
    setResults([]);
    if (limit < .01) {
      setNotice("Aucune mise · limite de perte atteinte.");
      return;
    }
    request.matches=displayedGames(matches.map(m=>({...m,
      odds:m.odds.filter(q=>q.provider!=="Estimation BETLAB")})));
    if (!request.matches.length) {
      setNotice("Aucune mise · seules des cotes estimées sont disponibles.");
      return;
    }
    const labels=[...new Set(matches.map(m=>m.competitionName ?? ""))];
    if ("budget" in request) {
      request.history=(await api.get("/training/model-history", {
        params: { before: request.matches[0]!.date.slice(0,10) },
      })).data.data.slice(-120);
    }
    const plan=await protectedTest(request,labels,limit);
    if (!active.current) return;
    if (!plan.tickets.length || !plan.assessment) {
      setNotice("Aucune mise · "+plan.reason);
      return;
    }
    const r=plan.assessment;
    const pct=(x:number)=>x<.0001?"< 0,01 %":x.toLocaleString("fr-FR",{style:"percent",maximumFractionDigits:2});
    const note=(plan.exploratory ? "Critères de l’objectif non atteints. Simulation hors classement. " : "")+
      "Estimations sur 8 192 scénarios · bénéfice "+pct(r.profit)+" · mise récupérée "+pct(r.recovery)
      +" · perte totale "+pct(r.totalLoss)+(plan.exploratory ? "" : " · "+plan.eligible+" matchs admissibles")
      +(plan.experts ? " · "+plan.experts+" modèles consultés" : "");
    await test(plan.model,plan.tickets,plan.stakes,request.goal,note,plan.exploratory);
  }
  async function test(mode: string, tickets: string[][], stake: string | string[], goal: AutomaticGoal = "auto", note="", exploratory=false) {
    if (!active.current) return;
    setNotice("");
    setResults([]);
    const stakes = Array.isArray(stake) ? stake : tickets.map(() => stake);
    const cost=stakes.reduce((n,s)=>n+Math.round(+s*100),0);
    if (cost>Math.round(limit*100)) throw Error("Mise supérieure à la limite de la session.");
    const response = await api.post<{ data: Outcome[] }>("/training/model-test",
      Array.isArray(stake) ? { tickets, stakes } : { tickets, stake }, { timeout: 45000 });
    if (!active.current) return;
    const outcomes = response.data.data;
    if (outcomes.length !== tickets.length) throw Error("Réponse incomplète. Réessayez.");
    record(Math.max(0,cost-outcomes.reduce((n,r)=>n+Math.round(+r.payout*100),0)));
    setNotice(note);
    const sizes = [...new Set(tickets.map(ticket => ticket.length))].sort((a, b) => a - b);
    setChoice((exploratory ? "Simulation exploratoire · " : "") + modelLabel(mode) + " · " + tickets.length + (tickets.length > 1 ? " tickets" : " ticket") +
      " · " + sizes.join(", ") + (sizes.at(-1) === 1 ? " match" : " matchs") + " par ticket · " + automaticGoals[goal][0]);
    setResults(outcomes.map(({ legs, ...outcome }, index) => ({
      ticket: {
        ...outcome, stake: stakes[index]!, currency, portfolio_name: "Test non enregistré",
        selections: JSON.stringify(legs.map(leg => ({ ...leg, prediction_model: mode }))),
      },
    })));
    if(exploratory) return;
    add(goal==="v2"?"meta-v2":mode, {
      count: tickets.length,
      won: outcomes.filter(row => row.status === "won").length,
      picks: outcomes.reduce((sum, row) => sum + row.legs.filter(leg => leg.verdict !== "void").length, 0),
      correct: outcomes.reduce((sum, row) => sum + row.legs.filter(leg =>
        leg.verdict === "won" || leg.verdict === "half_won").length, 0),
      staked: stakes.reduce((sum, amount) => sum + Math.round(Number(amount) * 100), 0),
      returned: outcomes.reduce((sum, row) => sum + Math.round(Number(row.payout) * 100), 0),
    });
  }
  return (
    <>
      <div className="model-dialog" onChange={e=>{
        if ((e.target as HTMLElement).closest(".goal-field")) {
          setNotice("");
          setResults([]);
        }
      }}>
        {automatic
          ? <AutomaticForm matches={matches} currency={currency} test={test} guard={guard} />
          : <ModelForm matches={matches} training currency={currency} test={test} guard={guard} initialModel={initialModel} />}
      </div>
      {notice && <p className="risk-note" role="status">{notice}</p>}
      {results.length > 0 && (
        <div ref={output} className="test-output">
          <div className="model-badge">{automatic && "Modèle retenu · "}{choice}</div>
          <SimulationResults results={results} onReset={() => { setResults([]); setNotice(""); }} />
        </div>
      )}
    </>
  );
}

export function ModelTests({ currency, automatic, initialModel }: TestProps) {
  const [capital,setCapital]=useState("");
  const [stop,setStop]=useState("");
  const [lost,setLost]=useState(0);
  const limit=Math.max(0,Math.min(capital ? Math.floor((Math.round(+capital*100)-lost)*.02) : Infinity,
    stop ? Math.round(+stop*100)-lost : Infinity))/100;
  return (
    <section className="model-tests" aria-label={automatic ? "Tests Automatiques" : "Tests Modèles"}>
      <details className="risk-limits">
        <summary>Limites de simulation · {Number.isFinite(limit) ? limit.toFixed(2)+" "+currency+" maximum" : "facultatives"}</summary>
        <div className="model-fields">
          <label>Capital fictif ({currency})<input type="number" min="0.01" step="0.01" value={capital} onChange={e=>setCapital(e.target.value)} /></label>
          <label>Seuil de perte ({currency})<input type="number" min="0.01" step="0.01" value={stop} onChange={e=>setStop(e.target.value)} /></label>
        </div>
        <small>Plafond par test de 2 % du capital restant si renseigné. Pertes cumulées de { (lost/100).toFixed(2) } {currency}, sans déduire les gains. Réinitialisation en quittant les tests.</small>
      </details>
      <TrainingMatches renderPool={(matches, filter) => (
        <TestRun key={String(automatic) + filter} matches={matches} currency={currency} automatic={automatic} initialModel={initialModel}
          limit={limit} record={amount=>setLost(previous=>previous+amount)} />
      )} />
    </section>
  );
}
