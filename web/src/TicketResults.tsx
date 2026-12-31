import type { ReactNode } from "react";
import {
  CircleCheck,
  CircleX,
  CircleMinus,
  Clock3,
  Ticket,
} from "lucide-react";
import type { Lab } from "./App";
import { modelLabel } from "./prediction/catalog";
import { oddsText, selectionLabel } from "./markets";
import "./ticket-results.css";

type SavedTicket = Lab["tickets"][number];
type TicketData = SavedTicket | (Omit<SavedTicket, "uuid" | "created_at" | "portfolio_id"> & {
  uuid?: never;
  created_at?: never;
});
export type Result = { ticket?: TicketData; message?: string };
type Score = { home_score: number; away_score: number };
export type Leg = {
  prediction_model?: string;
  match_id: string;
  label: string;
  provider?: string;
  selection: string;
  locked_odds: string;
  verdict?: string;
  training?: boolean;
  live_score?: Score;
  actual_score?: Score;
  simulated_score?: Score;
};
const statuses: Record<string, string> = {
  pending: "En attente",
  won: "Gagné",
  half_won: "Demi-gain",
  half_lost: "Demi-perte",
  void: "Remboursé",
  lost: "Perdu",
  validated: "En attente du résultat",
  cancelled: "Annulé",
  refunded: "Remboursé",
  draft: "Brouillon",
};

export function TicketMatches({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  if (!count) return null;
  return (
    <details className="ticket-matches">
      <summary>
        {count} match{count > 1 && "s"}
      </summary>
      {children}
    </details>
  );
}

function VerdictIcon({ value }: { value: string }) {
  const Icon =
    value === "won"
      ? CircleCheck
      : value === "lost"
        ? CircleX
        : (value === "validated" || value === "pending")
          ? Clock3
          : CircleMinus;
  return <Icon size={16} aria-hidden="true" />;
}

function MatchResult({ leg }: { leg: Leg }) {
  const score = leg.actual_score ?? leg.live_score ?? leg.simulated_score;
  const [home, away] = leg.label.split(" – ");
  return (
    <div className="result-match">
      <div className="result-teams">
        <div>{home}</div>
        {score ? (
          <div className="final-score">
            <small>{leg.live_score ? "En cours" : leg.actual_score ? "Score réel" : "Score fictif"}</small>
            <b>
              {score.home_score} – {score.away_score}
            </b>
          </div>
        ) : (
          <small>{leg.training ? "Score indisponible" : "–"}</small>
        )}
        <div>{away}</div>
      </div>
      <div className="result-pick">
        <div>
          {selectionLabel(leg.selection, true)}{" "}
          <b>× {oddsText(leg.locked_odds)}</b>
          {leg.provider && <small>{leg.provider}</small>}
        </div>
        {leg.verdict && (
          <span data-verdict={leg.verdict}>
            <VerdictIcon value={leg.verdict} />
            {statuses[leg.verdict] ?? leg.verdict}
          </span>
        )}
      </div>
    </div>
  );
}

function money(amount: string | number, currency: string) {
  return (
    Number(amount).toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) +
    " " +
    currency
  );
}

// Match the API's half-up rounding per ticket before adding missed payouts.
function missedCents(ticket: TicketData) {
  if (ticket.status !== "lost" || !ticket.total_odds) return 0n;
  const stake = BigInt(Math.round(Number(ticket.stake) * 100));
  const odds = BigInt(Math.round(Number(ticket.total_odds) * 10000));
  return (stake * odds + 5000n) / 10000n;
}

function MissedGain({ cents, currency, total = false }: {
  cents: bigint;
  currency: string;
  total?: boolean;
}) {
  if (!cents) return null;
  return (
    <div className="missed-gain" title="Mise × cote totale des tickets perdus, mise incluse">
      <dt>{total ? "Gains manqués" : "Gain manqué"}</dt>
      <dd>{(cents / 100n).toLocaleString("fr-FR")},{String(cents % 100n).padStart(2, "0")} {currency}</dd>
    </div>
  );
}

export function TicketCard({
  ticket,
  currency,
  number,
  children,
}: {
  ticket: TicketData;
  currency: string;
  number?: number;
  children?: ReactNode;
}) {
  const legs: Leg[] = ticket.total_odds ? JSON.parse(ticket.selections) : [];
  const matches = legs.map((leg) => (
    <MatchResult key={leg.match_id} leg={leg} />
  ));
  return (
    <article className="result-ticket">
      <div className="result-heading">
        <div>
          <h3>
            <Ticket size={18} aria-hidden="true" />
            {number ? "Ticket " + number : ticket.portfolio_name}
          </h3>
          <small>
            {legs.length > 1 ? "Combiné" : "Simple"}
            {number && legs.length > 1 && " · " + legs.length + " matchs"}
            {ticket.uuid && " · N° " + ticket.uuid.slice(0, 8)}
            {legs[0]?.prediction_model && (
              <b className="model-badge">Modèle · {modelLabel(legs[0].prediction_model)}</b>
            )}
          </small>
        </div>
        <strong data-verdict={ticket.status}>
          <VerdictIcon value={ticket.status} />
          {statuses[ticket.status] ?? ticket.status}
        </strong>
      </div>
      {number ? (
        matches
      ) : (
        <TicketMatches count={legs.length}>{matches}</TicketMatches>
      )}
      <dl className="ticket-figures">
        <div>
          <dt>Mise</dt>
          <dd>{money(ticket.stake, currency)}</dd>
        </div>
        <div>
          <dt>Cote totale</dt>
          <dd>{ticket.total_odds ? oddsText(ticket.total_odds) : "—"}</dd>
        </div>
        <div>
          <dt>Retour</dt>
          <dd data-verdict={ticket.status}>
            {ticket.payout != null ? money(ticket.payout, currency) : "—"}
          </dd>
        </div>
        <MissedGain cents={missedCents(ticket)} currency={currency} />
      </dl>
      <div className="result-meta">
        <span>
          {legs[0]?.training
            ? "Entraînement"
            : legs[0]?.simulated_score
              ? "Simulation fictive"
              : "Résultats officiels"}
          {number && " · " + ticket.portfolio_name}
        </span>
        {ticket.created_at && <time>
          {new Date(ticket.created_at.replace(" ", "T") + "Z").toLocaleString(
            "fr-FR",
            { dateStyle: "short", timeStyle: "short" },
          )}
        </time>}
      </div>
      {children}
    </article>
  );
}

export function SimulationResults({
  results,
  onReset,
}: {
  results: Result[];
  onReset: () => void;
}) {
  const settled = results.flatMap(({ ticket }) =>
    ticket && ticket.payout != null ? [ticket] : [],
  );
  const currency = settled[0]?.currency ?? "";
  const stake = settled.reduce(
    (sum, t) => sum + Math.round(Number(t.stake) * 100),
    0,
  );
  const returned = settled.reduce(
    (sum, t) => sum + Math.round(Number(t.payout) * 100),
    0,
  );
  const net = returned - stake;
  const missed = settled.reduce((sum, ticket) => sum + missedCents(ticket), 0n);
  const won = settled.filter((t) => t.status === "won").length;
  const lost = settled.filter((t) => t.status === "lost").length;
  return (
    <section aria-live="polite" className="simulation-results">
      <div className="bar">
        <h2>{settled[0] && !settled[0].uuid ? "Résultats du test" : "Résultats de la simulation"}</h2>
        <button className="primary" onClick={onReset}>
          {results.some((r) => !r.ticket)
            ? "Corriger les tickets refusés"
            : settled[0] && !settled[0].uuid ? "Fermer les résultats" : "Nouvelle simulation"}
        </button>
      </div>
      {settled.length > 0 && (
        <div className="result-overview">
          <div>
            <small>Bilan virtuel</small>
            <div
              className="net-result"
              data-verdict={net > 0 ? "won" : net < 0 ? "lost" : "refunded"}
            >
              {net > 0 ? "+" : ""}
              {money(net / 100, currency)}
            </div>
          </div>
          <dl>
            <div>
              <dt>Total misé</dt>
              <dd>{money(stake / 100, currency)}</dd>
            </div>
            <div>
              <dt>Retour total</dt>
              <dd>{money(returned / 100, currency)}</dd>
            </div>
            <MissedGain cents={missed} currency={currency} total />
          </dl>
          <div className="result-counts">
            <span data-verdict="won">
              <VerdictIcon value="won" />
              {won} gagné{won > 1 && "s"}
            </span>
            <span data-verdict="lost">
              <VerdictIcon value="lost" />
              {lost} perdu{lost > 1 && "s"}
            </span>
            {settled.length > won + lost && (
              <span>{settled.length - won - lost} remboursé(s)</span>
            )}
          </div>
        </div>
      )}
      <div className="result-grid">
        {results.map(({ ticket, message }, i) =>
          ticket ? (
            <TicketCard
              key={ticket.uuid ?? i}
              number={i + 1}
              ticket={ticket}
              currency={ticket.currency}
            />
          ) : (
            <article key={i}>
              <h3>Ticket {i + 1}</h3>
              <p role="alert">Refusé · {message}</p>
            </article>
          ),
        )}
      </div>
    </section>
  );
}
