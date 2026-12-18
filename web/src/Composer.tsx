import { TrainingMatches } from "./TrainingMatches";
import { markets, selectionLabel, oddsText } from "./markets";
import { Ticket as TicketIcon, X } from "lucide-react";
import { useRef, useSyncExternalStore, useState } from "react";
import { SimulationResults, TicketMatches, type Result } from "./TicketResults";
import type { Lab } from "./App";
import { httpClient as api } from "./shared/api/httpClient";

type Pick = Lab["matches"][number]["odds"][number] & { label: string };
type Draft = {
  key: string;
  stake: string;
  picks: Record<string, Pick>;
  error?: string;
};
const compact = window.matchMedia?.("(max-width: 760px)");
function subscribeLayout(update: () => void) {
  if (!compact) return () => {};
  compact.addEventListener("change", update);
  return () => compact.removeEventListener("change", update);
}

export function Composer({
  data,
  wallet,
  visible,
  busy,
  act,
  showTickets,
}: {
  data: Lab;
  wallet: Lab["portfolios"][number] | undefined;
  visible: boolean;
  busy: boolean;
  act: (task: () => Promise<unknown>, success?: string) => Promise<void>;
  showTickets: () => void;
}) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [pending, setPending] = useState<Draft["picks"]>({});
  const [nextStake, setNextStake] = useState("10");
  const count = Object.keys(pending).length;

  const mobile = useSyncExternalStore(
    subscribeLayout,
    () => compact?.matches ?? false,
  );
  const sheet = useRef<HTMLDialogElement>(null);
  const [active, select] = useState(0);
  const [training, setTraining] = useState(true);
  const [instant, setInstant] = useState(true);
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
    clearSelection();
  }
  function toggle(id: string, q: Pick) {
    if (oddsDisabled) return;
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
    if (!wallet || !draft || count || warning) return;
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
      window.scrollTo(0, 0);
    } else showTickets();
  }
  if (!visible) return null;
  if (wallet && results.length)
    return (
      <SimulationResults results={results} onReset={() => setResults([])} />
    );
  const tickets = wallet && (
    <div className="ticket-workspace">
      <div className="bar">
        <h2>Mes tickets · {drafts.length}/50</h2>
        {mobile && (
          <button
            aria-label="Fermer les tickets"
            onClick={() => sheet.current?.close()}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <div className="ticket-scroll">
        {count > 0 && (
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
        )}
        {draft ? (
          <>
            <div className="switches actions">
              <button
                disabled={oddsDisabled || count > 0}
                onClick={() => {
                  setPending({ ...draft.picks });
                  setNextStake(draft.stake);
                  sheet.current?.close();
                }}
              >
                Dupliquer le ticket {active + 1}
              </button>
            </div>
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
              <div className="slip-line">
                <b>{picks.length === 1 ? "Simple" : "Combiné"}</b>
                <span>
                  {picks.length} sélection{picks.length > 1 && "s"}
                </span>
              </div>
              <TicketMatches key={active} count={picks.length}>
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
              {picks.length > 0 && (
                <div className="slip-line">
                  Cote totale <b>{oddsText(combinedOdds.toFixed(4))}</b>
                </div>
              )}
              <label>
                Mise virtuelle du ticket {active + 1}
                <input
                  type="number"
                  min=".01"
                  step=".01"
                  value={draft.stake}
                  disabled={busy}
                  onChange={(e) => edit({ stake: e.target.value })}
                />
              </label>
              {picks.length > 0 && (
                <div className="slip-line" aria-live="polite">
                  Retour potentiel
                  <b>
                    {Number.isFinite(potential) && potential > 0
                      ? "≈ " + potential.toFixed(2) + " " + wallet.currency
                      : "—"}
                  </b>
                </div>
              )}
              <button disabled={busy} onClick={removeTicket}>
                Supprimer le ticket {active + 1}
              </button>
            </section>
          </>
        ) : (
          count === 0 && (
            <div className="panel" role="status">
              Sélectionnez vos cotes, puis cliquez sur « Nouveau ticket ».
            </div>
          )
        )}
        {training ? (
          <span>
            Le serveur vérifie vos choix avec les résultats réels après
            validation.
          </span>
        ) : (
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
      </div>
      <footer className="ticket-summary">
        <strong>
          Total misé · {(total / 100).toFixed(2)} {wallet.currency}
        </strong>
        {warning && <span>{warning}</span>}
        <div className="ticket-actions">
          <button disabled={cannotCreate} onClick={createTicket}>
            + Nouveau ticket
          </button>
          <button
            className="primary"
            disabled={
              busy || !draft || count > 0 || !data.verified || !!warning
            }
            onClick={() => void act(run)}
          >
            Simuler
          </button>
        </div>
      </footer>
    </div>
  );
  return (
    <div className={wallet ? "columns composer" : "composer"}>
      {wallet &&
        (mobile ? (
          <>
            <div className="ticket-launch">
              <button
                disabled={busy}
                onClick={() => sheet.current?.showModal()}
              >
                <TicketIcon size={18} /> Mes tickets ({drafts.length})
              </button>
              <button
                className="primary"
                disabled={cannotCreate}
                onClick={createTicket}
              >
                + Nouveau ticket{count > 0 && " (" + count + ")"}
              </button>
            </div>
            <dialog
              ref={sheet}
              aria-label="Mes tickets"
              className="ticket-sheet"
            >
              {tickets}
            </dialog>
          </>
        ) : (
          <aside className="ticket-sidebar">{tickets}</aside>
        ))}
      <section>
        {data.matches.length > 0 && (
          <div className="switches">
            <button
              aria-pressed={training}
              disabled={busy || drafts.length > 0 || count > 0}
              onClick={() => setTraining(true)}
            >
              Entraînement
            </button>
            <button
              aria-pressed={!training}
              disabled={busy || drafts.length > 0 || count > 0}
              onClick={() => setTraining(false)}
            >
              Matchs à venir
            </button>
          </div>
        )}
        {training ? (
          <TrainingMatches
            render={(m) => (
              <MatchCard
                key={m.uuid}
                m={m}
                pick={pending[m.uuid]}
                busy={oddsDisabled}
                toggle={toggle}
              />
            )}
          />
        ) : (
          data.matches.map((m) => (
            <MatchCard
              key={m.uuid}
              m={m}
              pick={pending[m.uuid]}
              busy={oddsDisabled}
              toggle={toggle}
            />
          ))
        )}
      </section>
    </div>
  );
}
const shortTitles: Record<string, string> = {
  "Résultat du match": "1X2",
  "Les deux équipes marquent": "Les deux marquent",
  "Total de buts": "Over / Under",
  "Handicap asiatique": "Handicap",
  "Autres marchés": "Autres",
};
function MatchCard({
  m,
  pick,
  busy,
  toggle,
}: {
  m: Lab["matches"][number];
  pick: Pick | undefined;
  busy: boolean;
  toggle: (id: string, q: Pick) => void;
}) {
  const [marketTitle, setMarketTitle] = useState("");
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

  return (
    <article className="fixture">
      <div className="fixture-heading">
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
              : m.data_origin}
        </small>
        <h3>
          {m.home} – {m.away}
        </h3>
      </div>{" "}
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
              onClick={() => setMarketTitle(group.title)}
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
        {!quotes.length && <span>Cotes indisponibles pour ce marché</span>}
        {m.day && quotes.length > 0 && (
          <div className="price-source">
            {quotes.some((q) => q.provider === "Estimation BETLAB") && (
              <span>≈ Cotes estimées par BETLAB</span>
            )}
            {[...new Set(quotes.map((q) => q.provider))]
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
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
