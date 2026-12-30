import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GitCompare, Lock } from "lucide-react";
import { httpClient as api } from "@/shared/api/httpClient";
import { message } from "@/shared/api/forms";

type StrategyItem = { uuid: string; name: string; rules: string };
type ComparisonStrategyResult = {
  strategy_uuid: string;
  strategy_name: string;
  decided_bets: number;
  win_rate_pct: string | null;
  net_profit: string;
  roi_pct: string | null;
  yield_pct: string | null;
  max_drawdown_pct: string;
  avg_odds: string | null;
  equity_curve: string[];
};
type ComparisonRecord = {
  uuid: string;
  name: string;
  result: {
    period: { from: string; to: string };
    initial_capital: string;
    ranking_note: string;
    disclaimer: string;
    strategies: ComparisonStrategyResult[];
  };
  created_at: string;
};

const LINE_COLORS = ["#10b981", "#06b6d4", "#f59e0b", "#a855f7", "#ef4444"];

export function ComparatorPanel({
  strategies,
  enabled,
}: {
  strategies: StrategyItem[];
  enabled: boolean;
}) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [from, setFrom] = useState("2025-08-01");
  const [to, setTo] = useState("2026-06-30");
  const [capital, setCapital] = useState("1000.00");
  const [origin, setOrigin] = useState("verified_historical");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [active, setActive] = useState<ComparisonRecord | null>(null);

  const history = useQuery({
    queryKey: ["strategy-comparisons"],
    enabled,
    queryFn: async () =>
      (await api.get("/strategy-comparisons")).data.data as ComparisonRecord[],
  });

  function toggleStrategy(uuid: string) {
    setSelected((prev) =>
      prev.includes(uuid)
        ? prev.filter((id) => id !== uuid)
        : prev.length < 5
          ? [...prev, uuid]
          : prev,
    );
  }

  async function onCompare(e: FormEvent) {
    e.preventDefault();
    if (selected.length < 2) {
      setErrorMsg("Sélectionnez au moins 2 stratégies à comparer.");
      return;
    }
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await api.post("/strategy-comparisons", {
        strategy_uuids: selected,
        from,
        to,
        initial_capital: capital,
        data_origin: origin,
      });
      setActive({
        uuid: res.data.data.uuid,
        name: res.data.data.name,
        result: res.data.data.result,
        created_at: new Date().toISOString(),
      });
      await qc.invalidateQueries({ queryKey: ["strategy-comparisons"] });
    } catch (err) {
      setErrorMsg(message(err));
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Lock className="h-5 w-5 text-amber-400" />
          Comparateur de stratégies (Offre Pro / Premium)
        </h2>
        <p className="text-sm text-slate-400">
          Passez à l’offre Pro ou Premium pour comparer jusqu’à 5 stratégies sur une même période et un même capital virtuel.
        </p>
      </section>
    );
  }

  const displayed = active ?? history.data?.[0] ?? null;
  const maxSteps = displayed
    ? Math.max(...displayed.result.strategies.map((s) => s.equity_curve.length), 0)
    : 0;
  const chartData = Array.from({ length: maxSteps }, (_, idx) => {
    const point: Record<string, string | number> = { step: idx === 0 ? "0" : `#${idx}` };
    displayed?.result.strategies.forEach((s) => {
      const v = s.equity_curve[idx];
      if (v !== undefined) point[s.strategy_name] = Number(v);
    });
    return point;
  });

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <GitCompare className="h-5 w-5 text-emerald-400" />
          Comparateur multi-stratégies
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Compare 2 à 5 stratégies sur la même période, le même capital initial et la même origine de données.
        </p>
      </div>

      <form
        onSubmit={(e) => void onCompare(e)}
        className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4"
      >
        <div className="flex flex-wrap gap-2">
          {strategies.length === 0 ? (
            <p className="text-sm text-slate-400">
              Créez au moins 2 stratégies dans l’onglet Backtesting pour utiliser le comparateur.
            </p>
          ) : (
            strategies.map((s) => (
              <button
                key={s.uuid}
                type="button"
                aria-pressed={selected.includes(s.uuid)}
                onClick={() => toggleStrategy(s.uuid)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                {s.name}
              </button>
            ))
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <label className="text-xs text-slate-300 flex flex-col gap-1">
            Du
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} required />
          </label>
          <label className="text-xs text-slate-300 flex flex-col gap-1">
            Au
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} required />
          </label>
          <label className="text-xs text-slate-300 flex flex-col gap-1">
            Capital initial virtuel
            <input value={capital} onChange={(e) => setCapital(e.target.value)} required />
          </label>
          <label className="text-xs text-slate-300 flex flex-col gap-1">
            Origine des données
            <select value={origin} onChange={(e) => setOrigin(e.target.value)}>
              <option value="verified_historical">Historique vérifié</option>
              <option value="synthetic_dev">Synthétique (Dev)</option>
            </select>
          </label>
        </div>

        {errorMsg && <p role="alert" className="text-xs text-rose-400">{errorMsg}</p>}

        <button className="primary" disabled={busy || selected.length < 2}>
          {busy ? "Comparaison en cours…" : `Comparer (${selected.length}/5)`}
        </button>
      </form>

      {displayed && (
        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-semibold">{displayed.name}</h3>
            <span className="text-xs text-slate-400">
              Période : {displayed.result.period.from} → {displayed.result.period.to} · Capital :{" "}
              {displayed.result.initial_capital}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Stratégie</th>
                  <th className="py-2 pr-4">Paris</th>
                  <th className="py-2 pr-4">Réussite</th>
                  <th className="py-2 pr-4">Yield</th>
                  <th className="py-2 pr-4">ROI</th>
                  <th className="py-2 pr-4">Profit net</th>
                  <th className="py-2 pr-4">Drawdown max</th>
                  <th className="py-2">Cote moy.</th>
                </tr>
              </thead>
              <tbody>
                {displayed.result.strategies.map((s) => (
                  <tr key={s.strategy_uuid} className="border-b border-slate-800/60">
                    <td className="py-2 pr-4 font-semibold">{s.strategy_name}</td>
                    <td className="py-2 pr-4 font-mono">{s.decided_bets}</td>
                    <td className="py-2 pr-4 font-mono">{s.win_rate_pct ?? "—"} %</td>
                    <td className="py-2 pr-4 font-mono text-cyan-300">{s.yield_pct ?? "—"} %</td>
                    <td className="py-2 pr-4 font-mono">{s.roi_pct ?? "—"} %</td>
                    <td className="py-2 pr-4 font-mono">{s.net_profit}</td>
                    <td className="py-2 pr-4 font-mono text-amber-300">{s.max_drawdown_pct} %</td>
                    <td className="py-2 font-mono">{s.avg_odds ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {chartData.length > 0 && (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="step" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#1e293b",
                      color: "#f8fafc",
                    }}
                  />
                  <Legend />
                  {displayed.result.strategies.map((s, idx) => (
                    <Line
                      key={s.strategy_uuid}
                      type="monotone"
                      dataKey={s.strategy_name}
                      stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <p className="text-xs text-amber-200/90">{displayed.result.ranking_note}</p>
        </div>
      )}
    </section>
  );
}
