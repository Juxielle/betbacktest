import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AreaChart, Area, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { httpClient as api } from "./shared/api/httpClient";
import type { Lab } from "./App";
import { fields, message } from "./shared/api/forms";

type Report = {
  roi_pct: string | null;
  yield_pct: string | null;
  win_rate_pct: string | null;
  max_drawdown_pct: string;
  decided_bets: number;
  missing_odds_count: number;
  equity_curve: string[];
  warnings: string[];
  windows: {
    start: string;
    in_sample_yield: string | null;
    out_of_sample_yield: string | null;
  }[];
};
type Props = {
  data: Lab;
  busy: boolean;
  act: (task: () => Promise<unknown>, success?: string) => Promise<void>;
};
export function Research({ data, busy, act }: Props) {
  const [id, select] = useState("");
  const uuid = id || data.backtests[0]?.uuid;
  const run = useQuery({
    queryKey: ["report", uuid],
    enabled: !!uuid,
    queryFn: async () =>
      (await api.get("/backtests/" + uuid)).data.data as {
        status: string;
        parameters: { data_origin: string; rules: { name: string } };
        report: Report | null;
      },
    refetchInterval: (q) =>
      ["queued", "running"].includes(q.state.data?.status ?? "") ? 2000 : false,
  });
  const report = run.data?.report;
  const [today] = useState(Date.now);
  const date = (days: number) =>
    new Date(today - days * 86400000).toISOString().slice(0, 10);
  return (
    <>
      <div className="columns">
        <form
          className="panel backtest-form"
          onSubmit={(e) => {
            const values = fields(e);
            void act(async () => {
              const resp = await api.post(
                "/backtests",
                { ...values, walk_forward: !!values.walk_forward },
                { headers: { "Idempotency-Key": crypto.randomUUID() } },
              );
              select(resp.data.data.uuid);
            });
          }}
        >
          <h2>Backtest historique</h2>
          <label>
            Stratégie
            <select name="strategy_id" required>
              {data.strategies.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="bar">
            <label>
              Du
              <input
                type="date"
                name="from"
                defaultValue={date(100)}
                required
              />
            </label>
            <label>
              Au
              <input type="date" name="to" defaultValue={date(0)} required />
            </label>
          </div>
          <label>
            Capital initial
            <input
              type="number"
              step=".01"
              min=".01"
              name="initial_capital"
              defaultValue="1000"
              required
            />
          </label>
          <label>
            Source
            <select name="data_origin">
              <option value="verified_historical">Historique vérifié</option>
              {import.meta.env.DEV && (
                <option value="synthetic_dev">Démonstration synthétique</option>
              )}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              name="walk_forward"
              disabled={!data.features.walk_forward_enabled}
            />{" "}
            Validation walk-forward
          </label>
          {!data.features.backtesting_enabled && (
            <small>Disponible avec Pro ou Premium</small>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              !data.features.backtesting_enabled ||
              !data.strategies.length
            }
          >
            Lancer le backtest
          </button>
        </form>
        <form
          className="panel strategy-form"
          onSubmit={(e) => {
            const { home = "", weekday, logic, ...values } = fields(e);
            const conditions = [];
            if (home.trim())
              conditions.push({
                field: "home",
                operator: "contains",
                value: home.trim(),
              });
            if (weekday)
              conditions.push({
                field: "weekday",
                operator: "eq",
                value: weekday,
              });
            const groups = conditions.length
              ? [{ logic, conditions }]
              : undefined;
            void act(
              () => api.post("/strategies", { ...values, groups }),
              "Stratégie enregistrée.",
            );
          }}
        >
          <h2>Nouvelle stratégie</h2>
          <label>
            Nom
            <input required name="name" />
          </label>
          <label>
            Résultat
            <select name="selection">
              {[
                "1",
                "X",
                "2",
                "1X",
                "X2",
                "12",
                "OVER_2.5",
                "UNDER_2.5",
                "BTTS",
                "NO_BTTS",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Cote minimale
            <input
              required
              type="number"
              min="1.0001"
              step=".0001"
              name="min_odds"
              defaultValue="1.5"
            />
          </label>
          <label>
            Cote maximale
            <input
              required
              type="number"
              min="1.0001"
              step=".0001"
              name="max_odds"
              defaultValue="3"
            />
          </label>
          <label>
            Mise fixe
            <input
              required
              type="number"
              min=".01"
              step=".01"
              name="stake"
              defaultValue="10"
            />
          </label>
          <details>
            <summary>Conditions facultatives</summary>
            <label>
              Combinaison
              <select name="logic">
                <option value="AND">Toutes les conditions</option>
                <option value="OR">Au moins une condition</option>
              </select>
            </label>
            <label>
              Nom du club à domicile contenant
              <input name="home" maxLength={100} />
            </label>
            <label>
              Jour du match (UTC)
              <select name="weekday">
                <option value="">Tous les jours</option>
                {[
                  "Lundi",
                  "Mardi",
                  "Mercredi",
                  "Jeudi",
                  "Vendredi",
                  "Samedi",
                  "Dimanche",
                ].map((day, i) => (
                  <option key={day} value={i + 1}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
          </details>
          <button disabled={busy}>Enregistrer</button>
        </form>
      </div>
      {uuid && (
        <article className="backtest-report">
          <h2>Rapport · {run.data?.parameters.rules.name}</h2>
          <select
            value={uuid}
            aria-label="Historique"
            onChange={(e) => select(e.target.value)}
          >
            {data.backtests.map((b) => (
              <option key={b.uuid} value={b.uuid}>
                {b.created_at} UTC
              </option>
            ))}
          </select>
          <p>
            {run.error ? message(run.error) : run.data?.status} ·{" "}
            {run.data?.parameters.data_origin}
          </p>
          {report && (
            <>
              <div className="switches">
                <a
                  href={`${api.defaults.baseURL ?? "/api/v1"}/backtests/${uuid}/export?format=csv`}
                  download={`betlab-backtest-${uuid}.csv`}
                  aria-disabled={!data.features.export_reports_enabled}
                  onClick={(e) => {
                    if (!data.features.export_reports_enabled) e.preventDefault();
                  }}
                >
                  Exporter CSV
                </a>
                <a
                  href={`${api.defaults.baseURL ?? "/api/v1"}/backtests/${uuid}/export?format=json`}
                  download={`betlab-backtest-${uuid}.json`}
                  aria-disabled={!data.features.export_reports_enabled}
                  onClick={(e) => {
                    if (!data.features.export_reports_enabled) e.preventDefault();
                  }}
                >
                  Exporter JSON
                </a>
              </div>
              <div className="bar">
                {Object.entries({
                  ROI: report.roi_pct,
                  Yield: report.yield_pct,
                  Victoires: report.win_rate_pct,
                  "Drawdown max": report.max_drawdown_pct,
                }).map(([name, value]) => (
                  <span key={name}>
                    {name} <b>{value === null ? "—" : value + " %"}</b>
                  </span>
                ))}
              </div>
              <p>
                {report.decided_bets} paris décidés ·{" "}
                {report.missing_odds_count} cotes manquantes ·{" "}
                {report.warnings.join(" · ")}
              </p>
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart
                  data={report.equity_curve.map((v) => ({
                    capital: Number(v),
                  }))}
                >
                  <YAxis domain={["auto", "auto"]} />
                  <Tooltip />
                  <Area
                    dataKey="capital"
                    stroke="#52e5ba"
                    fill="#125953"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
              {report.windows.map((w) => (
                <p key={w.start}>
                  {w.start} · Yield apprentissage {w.in_sample_yield ?? "—"} % ·
                  validation {w.out_of_sample_yield ?? "—"} %
                </p>
              ))}
            </>
          )}
        </article>
      )}
    </>
  );
}
