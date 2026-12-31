import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Lab } from "./App";
import { TicketCard } from "./TicketResults";
import { httpClient as api } from "./shared/api/httpClient";

const periods = [
  "Aujourd’hui",
  "Hier",
  "7 derniers jours",
  "1 mois",
  "3 mois",
  "Tout",
];
type Simulation = {
  simulation_id: string | null;
  started_at: string;
  ticket_count: number;
};
type Page = {
  data: Lab["tickets"];
  total: number;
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

function range(period: string) {
  if (period === "Tout") return {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  const end = new Date(today);
  if (period !== "Hier") end.setDate(end.getDate() + 1);
  if (period === "Hier") start.setDate(start.getDate() - 1);
  if (period === "7 derniers jours") start.setDate(start.getDate() - 6);
  if (period === "1 mois" || period === "3 mois") {
    const day = start.getDate();
    start.setDate(1);
    start.setMonth(start.getMonth() - (period === "1 mois" ? 1 : 3));
    const last = new Date(
      start.getFullYear(),
      start.getMonth() + 1,
      0,
    ).getDate();
    start.setDate(Math.min(day, last));
  }
  const utc = (date: Date) => date.toISOString().slice(0, 19).replace("T", " ");
  return { from: utc(start), until: utc(end) };
}

export function History({
  pending,
  busy,
  act,
}: {
  pending: boolean;
  busy: boolean;
  act: (task: () => Promise<unknown>) => Promise<void>;
}) {
  const periodKey=pending?"betlab.period.pending":"betlab.period.finished";
  const [period, change] = useState(()=>sessionStorage.getItem(periodKey)??"Tout");
  const [page, setPage] = useState(1);
  const [simulation, setSimulation] = useState("");
  const params = {
    state: pending ? 'pending' : 'finished',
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
      <h2>{pending ? 'Tickets en attente' : 'Historique de mes tickets'}</h2>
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
