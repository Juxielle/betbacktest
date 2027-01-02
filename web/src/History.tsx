import { periods, range } from "./periods";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Lab } from "./App";
import { formatCents, TicketCard } from "./TicketResults";
import { httpClient as api } from "./shared/api/httpClient";

type Simulation = {
  simulation_id: string | null;
  started_at: string;
  ticket_count: number;
};
type Page = {
  data: Lab["tickets"];
  total: number;
  potential_totals?: { currency: string; cents: string }[];
  last_page: number;
  simulations: Simulation[];
};

function simulationLabel({
  simulation_id,
  started_at,
  ticket_count,
}: Simulation) {
  const label = simulation_id
    ? new Date(started_at.replace(" ", "T") + "Z").toLocaleString("fr-FR", {
        dateStyle: "short",
        timeStyle: "medium",
      }) +
      " · N° " +
      simulation_id.slice(0, 6)
    : "Tickets sans simulation identifiée";
  return (
    label + " · " + ticket_count + (ticket_count > 1 ? " tickets" : " ticket")
  );
}

export function History({
  state,
  busy,
  act,
}: {
  state: "pending" | "finished" | "cancelled";
  busy: boolean;
  act: (task: () => Promise<unknown>) => Promise<void>;
}) {
  const pending = state === "pending";
  const periodKey = "betlab.period." + state;
  const [period, change] = useState(()=>sessionStorage.getItem(periodKey)??"Tout");
  const [page, setPage] = useState(1);
  const [simulation, setSimulation] = useState("");
  const params = {
    state,
    ...range(period),
    page,
    simulation_id: simulation || undefined,
  };
  const tickets = useQuery({
    queryKey: ["tickets", params],
    refetchInterval: 30000,
    queryFn: async () =>
      (await api.get("/tickets", { params })).data.data as Page,
    staleTime: 0,
  });
  return (
    <section className="ticket-history">
      <h2>{pending ? "Tickets en attente" : state === "cancelled" ? "Tickets annulés" : "Historique de mes tickets"}</h2>
      <div className="switches" role="group" aria-label="Période">
        {periods.map((p) => (
          <button
            key={p}
            aria-pressed={period === p}
            onClick={() => {
              sessionStorage.setItem(periodKey,p);
              change(p);
              setSimulation("");
              setPage(1);
            }}
          >
            {p}
          </button>
        ))}
      </div>
      {tickets.isPending ? (
        <p>Chargement…</p>
      ) : tickets.error ? (
        <p role="alert">
          Historique indisponible.{" "}
          <button onClick={() => void tickets.refetch()}>Réessayer</button>
        </p>
      ) : (
        <>
          <div className="bar history-filter">
            {tickets.data.simulations.length > 0 && (
              <label>
                Simulation
                <select
                  aria-label="Simulation"
                  value={simulation}
                  onChange={(event) => {
                    setSimulation(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Toutes les simulations</option>
                  {tickets.data.simulations.map((item) => (
                    <option
                      key={item.simulation_id ?? "unassigned"}
                      value={item.simulation_id ?? "unassigned"}
                    >
                      {simulationLabel(item)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p aria-live="polite">
              {tickets.data.total
                ? tickets.data.total +
                  " ticket" +
                  (tickets.data.total === 1 ? "" : "s")
                : "Aucun ticket sur cette période."}
              {pending && tickets.data.potential_totals?.map(({ currency, cents }) => (
                <span key={currency} className="potential-total" title="Somme des gains possibles de tous les tickets filtrés, mises incluses">
                  Gain total potentiel · <strong>{formatCents(BigInt(cents), currency)}</strong>
                </span>
              ))}
            </p>
          </div>
          <div className="result-grid history-grid">
            {tickets.data.data.map((ticket) => (
              <TicketCard
                key={ticket.uuid}
                ticket={ticket}
                currency={ticket.currency}
              >
                {ticket.status === "validated" && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act(() =>
                        api.post("/tickets/" + ticket.uuid + "/cancel"),
                      )
                    }
                  >
                    Annuler ce ticket
                  </button>
                )}
              </TicketCard>
            ))}
          </div>
          {tickets.data.last_page > 1 && (
            <div className="bar">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Précédent
              </button>
              {page} / {tickets.data.last_page}
              <button
                disabled={page >= tickets.data.last_page}
                onClick={() => setPage(page + 1)}
              >
                Suivant
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
