import { Sports, SportsLabel } from "./Sports";
import { TrainingMatches } from "./TrainingMatches";
import { AutomaticDialog } from "./AutomaticDialog";
import { ModelDialog } from "./ModelDialog";
import { useQueryClient } from "@tanstack/react-query";
import { markets, selectionLabel, oddsText } from "./markets";
import { Bot, Zap, Ticket, ChevronRight, X } from "lucide-react";
import { Activity, useLayoutEffect, useState, type RefObject } from "react";
import { SimulationResults, TicketMatches, type Result } from "./TicketResults";
import type { Lab } from "./App";
import { httpClient as api } from "./shared/api/httpClient";

function quoteAge(minutes: number) {
  if (minutes < 1) return "à l’instant";
  if (minutes < 60) return "il y a " + minutes + " min";
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? "il y a " + hours + " h " + String(minutes % 60).padStart(2, "0") : "il y a " + Math.floor(hours / 24) + " j";
}

type Pick = Lab["matches"][number]["odds"][number] & { label: string };
type Displayed = RefObject<Map<string, Lab["matches"][number]>>;
type Draft = {
  key: string;
  stake: string;
  picks: Record<string, Pick>;
  error?: string;
};
export function Composer({
  data,
  wallet,
  tab,
  busy,
  act,
  navigate,
  displayed,
  modelMatches,
  closeModel,
  onCount, openModel,
}: {
  data: Lab;
  wallet: Lab["portfolios"][number] | undefined;
  tab: string;
  busy: boolean;
  act: (task: () => Promise<unknown>, success?: string) => Promise<void>;
  navigate: (tab: "matches" | "pending" | "tickets") => void;
  displayed: Displayed;
  modelMatches: Lab["matches"] | null;
  closeModel: () => void;
  openModel: () => void;
  onCount: (count: number) => void;
}) {
  const cache = useQueryClient();
  const [autoGames,setAutoGames]=useState<Lab["matches"]|null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [pending, setPending] = useState<Draft["picks"]>({});
  const [nextStake, setNextStake] = useState("10");
  const count = Object.keys(pending).length;
  useLayoutEffect(() => {
    onCount(count || drafts.length);
  }, [count, drafts.length, onCount]);

  const [view, setView] = useState<"selected" | "open" | "results">("selected");
  const [active, select] = useState(0);
  const [training, setTraining] = useState(false);
  const [visitedTraining, visitTraining] = useState(false);
  const [demo, setDemo] = useState(false);
  const [simulate, setInstant] = useState(true);
  const instant = demo && simulate;
  const [results, setResults] = useState<Result[]>([]);
  const draft = drafts[active];
  const oddsDisabled = busy || !wallet || drafts.length >= 50;
  const cannotCreate = oddsDisabled || count === 0;
  const picks = Object.values(draft?.picks ?? {});
  const combinedOdds = picks.reduce((a, q) => a * Number(q.odds), 1);
  const potential = combinedOdds * Number(draft?.stake ?? 0);
  const total = drafts.reduce(
    (sum, d) => sum + Math.round(Number(d.stake) * 100),
    0,
  );
  const invalid = drafts.findIndex(
    (d) =>
      !Object.keys(d.picks).length ||
      !/^\d{1,9}(\.\d{1,2})?$/.test(d.stake) ||
      Number(d.stake) <= 0,
  );
  const restricted =
    !training &&
    !instant &&
    !data.features.combined_tickets_enabled &&
    drafts.some((d) => Object.keys(d.picks).length > 1);
  const warning = restricted
    ? "Les combinés sont disponibles en simulation instantanée avec votre formule."
    : invalid >= 0
      ? "Complétez les matchs et la mise du ticket " + (invalid + 1) + "."
      : total > Math.round(Number(wallet?.available_balance ?? 0) * 100)
        ? "Solde virtuel insuffisant."
        : "";
  function edit(change: Partial<Omit<Draft, "key" | "error">>) {
    setDrafts(
      drafts.map((d, i) =>
        i === active
          ? { ...d, ...change, key: crypto.randomUUID(), error: undefined }
          : d,
      ),
    );
  }
  function clearSelection() {
    setPending({});
    setNextStake("10");
  }
  function removeTicket() {
    setDrafts(drafts.filter((_, i) => i !== active));
    select(Math.max(0, active - 1));
  }
  function createTicket() {
    if (cannotCreate) return;
    setDrafts([
      ...drafts,
      { key: crypto.randomUUID(), stake: nextStake, picks: pending },
    ]);
    select(drafts.length);
    setResults([]);
    setView("open");
    clearSelection();
  }
  function toggle(id: string, q: Pick) {
    if (oddsDisabled) return;
    setView("selected");
    const next = { ...pending };
    if (next[id]?.uuid === q.uuid) delete next[id];
    else next[id] = q;
    if (Object.keys(next).length) setPending(next);
    else clearSelection();
  }
  function removePick(id: string) {
    if (!draft) return;
    const next = { ...draft.picks };
    delete next[id];
    if (Object.keys(next).length) edit({ picks: next });
    else removeTicket();
  }
  async function run() {
    if (!wallet || !draft || warning) return;
    const mutations = drafts.map((d) => ({
      client_mutation_id: d.key,
      portfolio_id: wallet.uuid,
      stake: d.stake,
      selections: Object.values(d.picks).map((q) => q.uuid),
      instant: training || instant,
      training,
    }));
    const response = await api.post(
      "/sync",
      { mutations },
      { headers: { "Idempotency-Key": draft.key } },
    );
    const batch: Result[] = response.data.data.results;
    if (batch.length !== drafts.length)
      throw Error("Réponse incomplète. Réessayez la simulation.");
    const failed = drafts.flatMap((d, i) =>
      batch[i]?.ticket
        ? []
        : [
            {
              ...d,
              error:
                batch[i]?.message === "expired"
                  ? "Match commencé. Retirez la sélection."
                  : batch[i]?.message === "odds_changed"
                    ? "Cote modifiée. Sélectionnez la nouvelle cote."
                    : batch[i]?.message,
            },
          ],
    );
    setDrafts(failed);
    select(0);
    if (training || instant || failed.length) {
      setResults(batch);
      setView("results");
      window.scrollTo(0, 0);
    } else navigate("pending");
  }
  return (
    <>
      {autoGames && <AutomaticDialog matches={autoGames} wallet={wallet} verified={data.verified}
        singlesOnly={!data.features.combined_tickets_enabled}
        close={()=>setAutoGames(null)}
        complete={()=>{setAutoGames(null);navigate("pending");void cache.invalidateQueries();}}/>}
      {modelMatches && (
        <ModelDialog singlesOnly={!data.features.combined_tickets_enabled} matches={modelMatches} training={training} wallet={wallet} verified={data.verified} close={closeModel}
          complete={batch => {
            setResults(batch);
            setView("results");
            closeModel();
            navigate(!training && !demo && batch.every(r=>r.ticket) ? "pending" : "tickets");
            window.scrollTo(0, 0);
            void cache.invalidateQueries();
          }} />
      )}
      {tab === "tickets" && (
        <section className="ticket-workspace">
          <div className="switches ticket-tabs" role="group" aria-label="Gestion des tickets">
            <button aria-pressed={view === "selected"} onClick={() => setView("selected")}>
              Matches sélectionnés <b>{count}</b>
            </button>
            <button aria-pressed={view === "open"} onClick={() => setView("open")}>
              Tickets ouverts <b>{drafts.length}</b>
            </button>
          </div>
          {view === "selected" ? (
            <>
              {count ? (
                <section className="panel pending-picks">
                  <div className="slip-line">
                    <b>Sélection en cours · {count}</b>
                    <button disabled={busy} onClick={clearSelection}>
                      Effacer
                    </button>
                  </div>
                  {Object.entries(pending).map(([id, q]) => (
                    <div className="pick-row" key={id}>
                      <div>
                        {q.label}
                        <div className="slip-line">
                          {selectionLabel(q.selection, true)}{" "}
                          {q.provider==="Estimation BETLAB" && <small>≈ Estimation BETLAB </small>}
                          <b>× {oddsText(q.odds)}</b>
                        </div>
                      </div>
                      <button
                        disabled={busy}
                        aria-label={"Désélectionner " + q.label}
                        onClick={() => toggle(id, q)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </section>
              ) : (
                <p role="status">Aucun match sélectionné. Choisissez une cote dans l’onglet Matchs.</p>
              )}
              {drafts.length >= 50 && <p role="status">Limite de 50 tickets ouverts atteinte.</p>}
              <footer className="ticket-actions">
                <button onClick={() => navigate("matches")}>Voir les matchs</button>
                <button className="primary" disabled={cannotCreate} onClick={createTicket}>
                  Créer le ticket
                </button>
              </footer>
            </>
          ) : view === "results" ? (
            <SimulationResults results={results} onReset={() => {
              setResults([]);
              if (drafts.length) {
                setView("open");
              } else {
                setView("selected");
                navigate("matches");
              }
            }} />
          ) : (
            <>
              {draft ? (
                <>
                  <section
                    className="panel builder"
                    aria-label={"Ticket " + (active + 1)}
                  >
                    <div className="switches">
                      {drafts.map((d, i) => (
                        <button
                          key={i}
                          disabled={busy}
                          aria-pressed={active === i}
                          onClick={() => select(i)}
                        >
                          Ticket {i + 1} · {Object.keys(d.picks).length}
                          {d.error && " !"}
                        </button>
                      ))}
                    </div>
                    {draft.error && <p role="alert">{draft.error}</p>}
                    <TicketMatches key={active} count={picks.length} kind={picks.length === 1 ? "Simple" : "Combiné"}>
                      {Object.entries(draft.picks).map(([id, q]) => (
                        <div className="pick-row" key={id}>
                          <div>
                            {q.label}
                            <div className="slip-line">
                              <b>{selectionLabel(q.selection, true)}</b>
                              <b>{oddsText(q.odds)}</b>
                            </div>
                            {q.provider && <small>{q.provider}</small>}
                          </div>
                          <button
                            disabled={busy}
                            aria-label={"Retirer " + q.label}
                            onClick={() => removePick(id)}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                    </TicketMatches>
                    <div className="draft-figures">
                      <label>
                        Mise ({wallet?.currency})
                        <input
                          aria-label={"Mise virtuelle du ticket " + (active + 1)}
                          type="number"
                          min=".01"
                          step=".01"
                          value={draft.stake}
                          disabled={busy}
                          onChange={(e) => edit({ stake: e.target.value })}
                        />
                      </label>
                      <div>Cote totale <b>{oddsText(combinedOdds.toFixed(4))}</b></div>
                      <div aria-live="polite">
                        Gain potentiel
                        <b className="draft-gain">
                          {Number.isFinite(potential) && potential > 0
                            ? "≈ " + potential.toFixed(2) + " " + wallet?.currency
                            : "—"}
                        </b>
                      </div>
                    </div>
                    <div className="draft-actions">
                      <button
                        aria-label={"Dupliquer le ticket " + (active + 1)}
                        disabled={oddsDisabled || count > 0}
                        onClick={() => {
                          setPending({ ...draft.picks });
                          setNextStake(draft.stake);
                          setView("selected");
                        }}
                      >
                        Dupliquer
                      </button>
                      <button disabled={busy} aria-label={"Supprimer le ticket " + (active + 1)} onClick={removeTicket}>
                        Supprimer
                      </button>
                    </div>
                  </section>
                </>
              ) : (
                <p role="status">Aucun ticket ouvert.</p>
              )}
              {draft && (
                <>
                  {training ? (
                    <span>
                      Le serveur vérifie vos choix avec les résultats réels après
                      validation.
                    </span>
                  ) : !demo ? <span>Règlement automatique au résultat officiel.</span> : (
                    <>
                      <label>
                        Mode de règlement
                        <select
                          disabled={busy}
                          value={instant ? "instant" : "official"}
                          onChange={(e) => {
                            setInstant(e.target.value === "instant");
                            setDrafts(
                              drafts.map((d) => ({ ...d, key: crypto.randomUUID() })),
                            );
                          }}
                        >
                          <option value="instant">Simulation instantanée</option>
                          <option value="official">
                            Attendre les résultats officiels
                          </option>
                        </select>
                      </label>
                      {instant && (
                        <span>
                          Scores fictifs tirés au hasard, communs à tous les tickets de
                          cette simulation.
                        </span>
                      )}
                    </>
                  )}
                </>
              )}
              <footer className="ticket-summary">
                <strong>
                  Total misé · {(total / 100).toFixed(2)} {wallet?.currency}
                </strong>
                {warning && <span>{warning}</span>}
                <div className="ticket-actions">
                  <button
                    className="primary"
                    disabled={
                      busy || !draft || !data.verified || !!warning
                    }
                    onClick={() => void act(run)}
                  >
                    {training || instant ? "Simuler les tickets" : "Valider les tickets"}
                  </button>
                </div>
              </footer>
            </>
          )}
        </section>
      )}
      <section className="composer" hidden={tab !== "matches"}>
        <div className="match-toolbar">
          <div className="mode-tabs" role="group" aria-label="Type de matchs">
            <button aria-pressed={!training && !demo} disabled={busy || drafts.length>0 || count>0} onClick={()=>{setDemo(false);setTraining(false)}}>Actualité</button>
            <button aria-pressed={training} disabled={busy || drafts.length>0 || count>0} onClick={()=>{visitTraining(true);setDemo(false);setTraining(true)}}>Entraînement</button>
            {data.matches.some(m=>m.data_origin==="synthetic_dev") && <button aria-pressed={demo} disabled={busy || drafts.length>0 || count>0} onClick={()=>{setTraining(false);setDemo(true)}}>Démo</button>}
          </div>
          <div className="play-actions">
          {!training && !demo && <button className="play-model" aria-label="Jouer en automatique" title="Jouer en automatique"
            aria-haspopup="dialog" disabled={busy} onClick={()=>setAutoGames([...displayed.current.values()])}>
            <Zap size={16}/>Auto
          </button>}
          <button className="play-model" aria-label="Jouer avec un modèle" title="Jouer avec un modèle" aria-haspopup="dialog" disabled={busy} onClick={openModel}>
            <Bot size={18}/><span>Jouer avec un modèle</span>
          </button>
          </div>
        </div>
        {visitedTraining && <Activity mode={training?"visible":"hidden"}>
          <TrainingMatches
            render={(m) => (
              <MatchCard
                key={m.uuid}
                displayed={displayed}
                m={m}
                pick={pending[m.uuid]}
                busy={oddsDisabled}
                toggle={toggle}
              />
            )}
          />
        </Activity>}
        <Activity mode={!training && !demo?"visible":"hidden"}>
          <Sports userKey={wallet?.uuid} render={m=><MatchCard key={m.uuid} displayed={displayed} m={m} pick={pending[m.uuid]} busy={oddsDisabled} toggle={toggle}/>}/>
        </Activity>
        {demo && (
          <div className="fixture-grid">
            {data.matches.filter(m=>m.data_origin==="synthetic_dev").map((m) => (
              <MatchCard
                key={m.uuid}
                displayed={displayed}
                m={m}
                pick={pending[m.uuid]}
                busy={oddsDisabled}
                toggle={toggle}
              />
            ))}
          </div>
        )}
        {count>0 && tab==="matches" && <button className="slip-float" onClick={()=>{setView("selected");navigate("tickets")}}>
          <Ticket size={19}/> {count} match{count>1?"s":""}
          <span>Cote × {oddsText(Object.values(pending).reduce((v,q)=>v*Number(q.odds),1).toFixed(4))}</span>
          <ChevronRight size={17}/>
        </button>}
      </section>
    </>
  );
}
const shortTitles: Record<string, string> = {
  "Résultat du match": "1X2",
  "Les deux équipes marquent": "Les deux marquent",
  "Total de buts": "Over / Under",
  "Handicap asiatique": "Handicap",
  "Autres marchés": "Autres",
};
function EstimateIndicator() {
  const [visible, setVisible] = useState(false);
  const label = "≈ Cotes virtuelles estimées par BETLAB";
  return (
    <button type="button" className="estimate-indicator" aria-label={label}
      onPointerEnter={e => { if (e.pointerType === "mouse") setVisible(true); }}
      onPointerLeave={e => { if (e.pointerType === "mouse") setVisible(false); }}
      onFocus={e => { if (e.currentTarget.matches(":focus-visible")) setVisible(true); }}
      onClick={e => { e.currentTarget.focus(); setVisible(true); }}
      onBlur={() => setVisible(false)}
      onKeyDown={e => { if (e.key === "Escape") setVisible(false); }}>
      {visible && <span role="tooltip">{label}</span>}
    </button>
  );
}

function MatchCard({
  m,
  displayed,
  pick,
  busy,
  toggle,
}: {
  m: Lab["matches"][number];
  displayed: Displayed;
  pick: Pick | undefined;
  busy: boolean;
  toggle: (id: string, q: Pick) => void;
}) {
  const [marketTitle, setMarketTitle] = useState("");
  useLayoutEffect(() => {
    const list = displayed.current;
    list.set(m.uuid, m);
    return () => { list.delete(m.uuid); };
  }, [displayed, m]);
  const codes = new Set(m.odds.map((q) => q.selection));
  const groups = [
    ...markets,
    {
      title: "Handicap asiatique",
      codes: [...codes].filter((code) => code.startsWith("AH_")),
    },
    {
      title: "Autres marchés",
      codes: [...codes].filter(
        (code) =>
          !code.startsWith("AH_") &&
          !markets.some((g) => g.codes.includes(code)),
      ),
    },
  ].filter((group) => group.codes.some((code) => codes.has(code)));
  const market =
    groups.find((group) => group.title === marketTitle) ?? groups[0];

  const quotes =
    market?.codes.flatMap((code) =>
      m.odds.filter((q) => q.selection === code),
    ) ?? [];
  const providers = [...new Set(quotes.map(q => q.provider))];
  const inlineSource = m.day && providers.length === 1 && providers[0] !== "Estimation BETLAB" &&
    market?.title !== "Total de buts" ? providers[0] : undefined;

  return (
    <article className="fixture">
      <div className="fixture-heading">
        {!m.day && providers.includes("Estimation BETLAB") && <EstimateIndicator />}
        <small>
          {m.kickoff_at.length === 10
            ? m.kickoff_at.split("-").reverse().join("/") + " · Heure inconnue"
            : new Date(m.kickoff_at.replace(" ", "T") + "Z").toLocaleString(
                "fr-FR",
                {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                },
              )}{" "}
          ·{" "}
          {m.day
            ? (m.round_label ?? (m.playoff ? "Barrage de maintien" : "J" + m.day)) +
              " · " +
              m.season
            : m.data_origin === "synthetic_dev"
              ? "Démo"
              : m.phase ? <SportsLabel m={m}/> : m.data_origin}
          {inlineSource && " · " + inlineSource}
        </small>
        <h3>
          {m.home} – {m.away}
        </h3>
      </div>{" "}
      {m.phase && (m.phase!=="NS" || !m.odds.length) && <small>
        {m.home_score!=null ? "90 min · "+m.home_score+" – "+m.away_score : m.live_home!=null ? m.live_home+" – "+m.live_away : ""}
        {m.checked_at && " · Relevé "+m.checked_at.slice(11,16)+" UTC"}
      </small>}
      {market && (
        <div
          role="tablist"
          aria-label={"Marchés · " + m.home + " – " + m.away}
          className="market-tabs"
        >
          {groups.map((group, index) => (
            <button
              key={group.title}
              id={m.uuid + "-market-" + index}
              role="tab"
              aria-label={
                group.title === "Total de buts"
                  ? "Over / Under · Total de buts"
                  : group.title
              }
              title={group.title}
              aria-controls={m.uuid + "-panel"}
              aria-selected={market === group}
              tabIndex={market === group ? 0 : -1}
              onClick={event => {
                setMarketTitle(group.title);
                const tab = event.currentTarget;
                const strip = tab.parentElement;
                if (strip && strip.scrollWidth > strip.clientWidth)
                  tab.scrollIntoView({ block: "nearest", inline: "center" });
              }}
              onKeyDown={(event) => {
                const next = {
                  ArrowRight: (index + 1) % groups.length,
                  ArrowLeft: (index + groups.length - 1) % groups.length,
                  Home: 0,
                  End: groups.length - 1,
                }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                setMarketTitle(groups[next]!.title);
                document.getElementById(m.uuid + "-market-" + next)?.focus();
              }}
            >
              {shortTitles[group.title] ?? group.title}
            </button>
          ))}
        </div>
      )}
      <div
        className="odds"
        role={market ? "tabpanel" : undefined}
        id={m.uuid + "-panel"}
        aria-labelledby={
          market ? m.uuid + "-market-" + groups.indexOf(market) : undefined
        }
      >
        {pick && !quotes.some((q) => q.uuid === pick.uuid) && (
          <small>
            Choix actuel · {selectionLabel(pick.selection, true)} ×{" "}
            {oddsText(pick.odds)}
          </small>
        )}
        {!quotes.length && (!m.phase || m.phase==="NS") && <span>Cotes indisponibles pour ce marché</span>}
        {m.day && quotes.length > 0 && !inlineSource && (
          <div className="price-source">
            {quotes.some((q) => q.provider === "Estimation BETLAB") && (
              <span>≈ Cotes estimées par BETLAB</span>
            )}
            {providers
              .filter((p) => p !== "Estimation BETLAB")
              .map((p) => (
                <span key={p}>
                  {market?.title === "Total de buts" && !m.round_label ? "2,5 buts · " : ""}
                  {p}
                </span>
              ))}
          </div>
        )}
        <div className={market?.codes.length === 3 ? "three" : "two"}>
          {quotes.map((q) => (
            <button
              key={q.uuid}
              title={q.source_at ? q.provider+" · "+q.source_at+" UTC" : q.provider}
              disabled={busy}
              aria-pressed={pick?.uuid === q.uuid}
              onClick={() =>
                toggle(m.uuid, {
                  ...q,
                  label:
                    m.home +
                    " – " +
                    m.away +
                    (m.season ? " · " + m.season : ""),
                })
              }
            >
              {selectionLabel(q.selection)}{" "}
              <b>
                {q.provider === "Estimation BETLAB" && "≈ "}
                {oddsText(q.odds)}
              </b>
              {q.source_at && q.provider!=="Estimation BETLAB" && <small style={{display:"block"}}>{q.provider?.split(" · ").at(-1)} · {q.age_minutes == null ? q.source_at.slice(11,16)+" UTC" : quoteAge(q.age_minutes)}</small>}
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
