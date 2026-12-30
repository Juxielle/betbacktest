import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, ShieldAlert, TrendingUp, Trophy } from "lucide-react";
import { httpClient as api } from "@/shared/api/httpClient";
import { message } from "@/shared/api/forms";

type AnalyticsOverview = {
  portfolio: {
    uuid: string;
    name: string;
    currency: string;
    initial_capital: string;
    available_balance: string;
  } | null;
  kpis: {
    net_profit: string;
    equity_curve: string[];
    won_bets: number;
    lost_bets: number;
    decided_bets: number;
    refunded_bets: number;
    total_staked_all: string;
    effective_staked: string;
    yield_pct: string | null;
    roi_pct: string | null;
    win_rate_pct: string | null;
    max_drawdown: string;
    max_drawdown_pct: string;
    avg_odds: string | null;
    longest_winning_streak: number;
    longest_losing_streak: number;
    gross_virtual_winnings: string;
    total_tickets: number;
  };
  by_status: Record<string, number>;
  by_odds_bucket: {
    bucket: string;
    bets: number;
    won: number;
    staked: string;
    net_profit: string;
    yield_pct: string | null;
  }[];
  by_month: {
    month: string;
    bets: number;
    won: number;
    staked: string;
    net_profit: string;
  }[];
};

export function DashboardPanel({ portfolioUuid }: { portfolioUuid?: string }) {
  const [days, setDays] = useState<number>(0);

  const overview = useQuery({
    queryKey: ["analytics-overview", portfolioUuid, days],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (portfolioUuid) params.set("portfolio_uuid", portfolioUuid);
      if (days > 0) params.set("days", String(days));
      const res = await api.get(`/analytics/overview?${params.toString()}`);
      return res.data.data as AnalyticsOverview;
    },
  });

  if (overview.isPending) return <p>Chargement du tableau de bord…</p>;
  if (overview.error) return <p role="alert">{message(overview.error)}</p>;

  const data = overview.data;
  const currency = data.portfolio?.currency ?? "EUR";
  const equitySeries = data.kpis.equity_curve.map((val, idx) => ({
    step: idx === 0 ? "Départ" : `#${idx}`,
    capital: Number(val),
  }));
  const bucketSeries = data.by_odds_bucket.map((b) => ({
    bucket: b.bucket,
    profit: Number(b.net_profit),
    bets: b.bets,
  }));

  const netPositive = Number(data.kpis.net_profit) >= 0;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-400" />
            Tableau de bord quantitatif
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Simulation virtuelle uniquement — capital fictif sans valeur monétaire.
          </p>
        </div>
        <div className="flex gap-2">
          {[
            { label: "Tout", value: 0 },
            { label: "7 j", value: 7 },
            { label: "30 j", value: 30 },
            { label: "90 j", value: 90 },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={days === opt.value}
              onClick={() => setDays(opt.value)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold"
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Solde virtuel disponible</div>
          <div className="text-2xl font-bold font-mono mt-1 text-slate-100">
            {data.portfolio?.available_balance ?? "0.00"} {currency}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Initial : {data.portfolio?.initial_capital ?? "0.00"} {currency}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Profit net virtuel</div>
          <div
            className={`text-2xl font-bold font-mono mt-1 ${netPositive ? "text-emerald-400" : "text-rose-400"}`}
          >
            {netPositive ? "+" : ""}
            {data.kpis.net_profit} {currency}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            ROI : {data.kpis.roi_pct ?? "—"} %
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Yield & Réussite</div>
          <div className="text-2xl font-bold font-mono mt-1 text-cyan-400">
            {data.kpis.yield_pct ?? "—"} %
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Réussite : {data.kpis.win_rate_pct ?? "—"} % ({data.kpis.won_bets}G /{" "}
            {data.kpis.lost_bets}P / {data.kpis.refunded_bets}R)
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Drawdown maximal</div>
          <div className="text-2xl font-bold font-mono mt-1 text-amber-400">
            {data.kpis.max_drawdown_pct} %
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Cote moy. : {data.kpis.avg_odds ?? "—"} · Séries +{data.kpis.longest_winning_streak}/-
            {data.kpis.longest_losing_streak}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            Évolution du capital virtuel ({currency})
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={equitySeries}>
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
                <Area
                  type="monotone"
                  dataKey="capital"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <Trophy className="h-4 w-4 text-cyan-400" />
            Profit net par tranche de cote ({currency})
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bucketSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#1e293b",
                    color: "#f8fafc",
                  }}
                />
                <Bar dataKey="profit" fill="#06b6d4" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        Les indicateurs statistiques reflètent uniquement vos simulations passées sur capital fictif et ne garantissent aucun résultat futur.
      </div>
    </section>
  );
}
