import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Lab } from "./App";
import { periods, range } from "./periods";
import { httpClient as api } from "./shared/api/httpClient";
import "./ledger.css";

type Entry = {
  uuid: string;
  type: string;
  ticket_uuid?: string | null;
  amount: string;
  balance_after: string;
  created_at: string;
};
type Page = { data: Entry[]; total: number; last_page: number };

const labels: Record<string, string> = {
  initial_capital: "Apport initial",
  admin_adjustment: "Ajustement",
  stake_lock: "Mise",
  stake_release: "Mise libérée",
  virtual_win: "Ticket gagné",
  virtual_loss: "Ticket perdu",
  virtual_refund: "Remboursement",
};
const number = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

function tone(value: number) {
  return value > 0 ? "positive" : value < 0 ? "negative" : undefined;
}

export function Ledger({ wallet }: { wallet: Lab["portfolios"][number] }) {
  const [period, setPeriod] = useState("Tout");
  const [page, setPage] = useState(1);
  const params = { ...range(period), page };
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["ledger", wallet.uuid, params],
    queryFn: async () => (await api.get("/portfolios/" + wallet.uuid + "/transactions", { params })).data.data as Page,
    refetchInterval: 30000,
  });

  return (
    <section className="ledger" aria-labelledby="ledger-title">
      <div className="ledger-title">
        <h2 id="ledger-title">Grand livre</h2>
        {data && <span>{data.total} opération{data.total > 1 ? "s" : ""} · {wallet.currency}</span>}
      </div>
      <div className="ledger-periods" role="group" aria-label="Période du grand livre">
        {periods.map(value => (
          <button key={value} aria-pressed={period === value} onClick={() => {
            setPeriod(value);
            setPage(1);
          }}>{value === "Tout" ? "Tous" : value}</button>
        ))}
      </div>
      {isPending ? <p role="status">Chargement…</p> : error ? (
        <p role="alert">Grand livre indisponible. <button onClick={() => void refetch()}>Réessayer</button></p>
      ) : !data.data.length ? <p role="status">Aucune opération sur cette période.</p> : (
        <>
          <div className="ledger-table">
            <table aria-label={"Opérations en " + wallet.currency}>
              <thead><tr>
                <th scope="col">Opération</th>
                <th scope="col">Montant</th>
                <th scope="col">Solde après</th>
              </tr></thead>
              <tbody>
                {data.data.map(entry => {
                  const amount = Number(entry.amount);
                  const balance = Number(entry.balance_after);
                  const time = entry.created_at.replace(" ", "T") + "Z";
                  const loss = entry.type === "virtual_loss";
                  return (
                    <tr key={entry.uuid}>
                      <th scope="row">
                        <span data-tone={loss ? "negative" : entry.type === "virtual_win" ? "positive" : undefined}>
                          {labels[entry.type] ?? entry.type}
                        </span>
                        <small>
                          <time dateTime={time}>{date.format(new Date(time))}</time>
                          {entry.ticket_uuid && <span> · N° {entry.ticket_uuid.slice(0, 8)}</span>}
                        </small>
                      </th>
                      <td data-tone={loss && !amount ? "negative" : tone(amount)}>
                        {amount > 0 && "+"}{number.format(amount)}
                      </td>
                      <td data-tone={tone(balance)}>{number.format(balance)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.last_page > 1 && <div className="ledger-pages">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>Précédent</button>
            <span>{page} / {data.last_page}</span>
            <button disabled={page >= data.last_page} onClick={() => setPage(page + 1)}>Suivant</button>
          </div>}
        </>
      )}
    </section>
  );
}
