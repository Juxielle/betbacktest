import { SportsAdmin } from "../../Sports";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings, Shield, Sliders, Users } from "lucide-react";
import { httpClient as api } from "@/shared/api/httpClient";
import { message } from "@/shared/api/forms";

type AdminDashboard = {
  users_registered: number;
  users_active_30d: number;
  paid_subscribers: number;
  mrr_eur: string;
  arr_eur: string;
  conversion_rate_pct: string;
  churn_rate_pct: string;
  backtests_total: number;
  backtests_this_month: number;
  estimated_provider_monthly_cost_eur: string;
};

type AdminUser = {
  uuid: string;
  name: string;
  email: string;
  status: string;
  roles: string[];
  plan: string;
};

type AdminPlan = {
  uuid: string;
  slug: string;
  name: string;
  price_monthly: string;
  price_yearly: string;
  currency: string;
  is_active: boolean;
  features: { feature_key: string; feature_type: string; value: string }[];
};

type SystemSetting = {
  key: string;
  value: string | null;
  value_type: string;
  is_public: boolean;
};

type AuditLog = {
  uuid: string;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  created_at: string;
};

export function AdminPanel() {
  const qc = useQueryClient();
  const [notice, setNotice] = useState("");
  const [planDrafts, setPlanDrafts] = useState<Record<string, { price_monthly: string; max_portfolios: string }>>({});
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({});

  const dashboard = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await api.get("/admin/dashboard")).data.data as AdminDashboard,
  });

  const users = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => (await api.get("/admin/users")).data.data as AdminUser[],
  });

  const plans = useQuery({
    queryKey: ["admin-plans"],
    queryFn: async () => (await api.get("/admin/plans")).data.data as AdminPlan[],
  });

  const settings = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      try {
        return (await api.get("/admin/settings")).data.data as SystemSetting[];
      } catch {
        return [];
      }
    },
  });

  const logs = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: async () => (await api.get("/admin/audit-logs")).data.data as AuditLog[],
  });

  async function toggleStatus(user: AdminUser) {
    const nextStatus = user.status === "active" ? "suspended" : "active";
    try {
      await api.patch(`/admin/users/${user.uuid}/status`, {
        status: nextStatus,
        reason: `Changement manuel de statut vers ${nextStatus} depuis le back-office.`,
      });
      setNotice(`Utilisateur ${user.email} passé en statut ${nextStatus}.`);
      await qc.invalidateQueries({ queryKey: ["admin-users"] });
      await qc.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    } catch (e) {
      setNotice(message(e));
    }
  }

  async function savePlan(plan: AdminPlan) {
    const currentPortfolios =
      plan.features.find((f) => f.feature_key === "max_portfolios")?.value ?? "1";
    const draft = planDrafts[plan.slug] ?? {
      price_monthly: plan.price_monthly,
      max_portfolios: currentPortfolios,
    };
    try {
      await api.put(`/admin/plans/${plan.slug}`, {
        price_monthly: draft.price_monthly,
        features: { max_portfolios: Number(draft.max_portfolios) },
      });
      setNotice(`Offre "${plan.name}" mise à jour et journalisée.`);
      await qc.invalidateQueries({ queryKey: ["admin-plans"] });
      await qc.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      await qc.invalidateQueries({ queryKey: ["plans"] });
    } catch (e) {
      setNotice(message(e));
    }
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    if (Object.keys(settingDrafts).length === 0) return;
    try {
      await api.put("/admin/settings", { settings: settingDrafts });
      setNotice("Paramètres globaux enregistrés et journalisés.");
      setSettingDrafts({});
      await qc.invalidateQueries({ queryKey: ["admin-settings"] });
      await qc.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    } catch (err) {
      setNotice(message(err));
    }
  }

  if (dashboard.error) {
    return (
      <section className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        Accès réservé aux administrateurs BETLAB ({message(dashboard.error)}).
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Shield className="h-5 w-5 text-emerald-400" />
          Administration SaaS BETLAB
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Supervision commerciale, gestion des offres/quotas dynamiques, utilisateurs, paramètres globaux et journal d’audit.
        </p>
      </div>

      {notice && <p role="status" className="text-xs text-emerald-300">{notice}</p>}

      {dashboard.data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">MRR / ARR</div>
            <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
              {dashboard.data.mrr_eur} €
            </div>
            <div className="text-xs text-slate-500">ARR : {dashboard.data.arr_eur} €</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Utilisateurs / Actifs 30j</div>
            <div className="text-xl font-bold font-mono mt-1">
              {dashboard.data.users_registered} / {dashboard.data.users_active_30d}
            </div>
            <div className="text-xs text-slate-500">
              Abonnés payants : {dashboard.data.paid_subscribers}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Conversion / Churn</div>
            <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
              {dashboard.data.conversion_rate_pct} %
            </div>
            <div className="text-xs text-slate-500">Churn : {dashboard.data.churn_rate_pct} %</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Backtests / Coût data</div>
            <div className="text-xl font-bold font-mono mt-1">{dashboard.data.backtests_total}</div>
            <div className="text-xs text-slate-500">
              Fournisseurs : {dashboard.data.estimated_provider_monthly_cost_eur} €/mois
            </div>
          </div>
        </div>
      )}

      {plans.data && plans.data.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <h3 className="font-semibold flex items-center gap-2">
            <Sliders className="h-4 w-4 text-emerald-400" /> Offres & Quotas dynamiques
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {plans.data.map((p) => {
              const defaultPortfolios =
                p.features.find((f) => f.feature_key === "max_portfolios")?.value ?? "1";
              const draft = planDrafts[p.slug] ?? {
                price_monthly: p.price_monthly,
                max_portfolios: defaultPortfolios,
              };
              return (
                <div key={p.slug} className="rounded-lg border border-slate-800 p-3 space-y-2 text-xs">
                  <div className="font-bold uppercase">{p.name}</div>
                  <label className="flex flex-col gap-1">
                    Prix mensuel ({p.currency})
                    <input
                      value={draft.price_monthly}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.slug]: { ...draft, price_monthly: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    Portefeuilles max
                    <input
                      type="number"
                      min="1"
                      value={draft.max_portfolios}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.slug]: { ...draft, max_portfolios: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <button type="button" className="primary" onClick={() => void savePlan(p)}>
                    Enregistrer
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h3 className="font-semibold flex items-center gap-2">
          <Users className="h-4 w-4 text-cyan-400" /> Utilisateurs
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Rôles</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Statut</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {users.data?.map((u) => (
                <tr key={u.uuid} className="border-b border-slate-800/60">
                  <td className="py-2 pr-3 font-mono">{u.email}</td>
                  <td className="py-2 pr-3">{u.roles.join(", ")}</td>
                  <td className="py-2 pr-3 uppercase">{u.plan}</td>
                  <td className="py-2 pr-3">{u.status}</td>
                  <td className="py-2">
                    <button type="button" onClick={() => void toggleStatus(u)}>
                      {u.status === "active" ? "Suspendre" : "Réactiver"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {settings.isSuccess && <SportsAdmin />}
      {settings.data && settings.data.length > 0 && (
        <form
          onSubmit={(e) => void saveSettings(e)}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3"
        >
          <h3 className="font-semibold flex items-center gap-2">
            <Settings className="h-4 w-4 text-amber-400" /> Paramètres globaux (Super Admin)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {settings.data.map((s) => (
              <label key={s.key} className="flex flex-col gap-1">
                <span className="font-mono text-slate-400">{s.key}</span>
                <input
                  value={settingDrafts[s.key] ?? s.value ?? ""}
                  onChange={(e) =>
                    setSettingDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))
                  }
                />
              </label>
            ))}
          </div>
          <button className="primary" disabled={Object.keys(settingDrafts).length === 0}>
            Mettre à jour les paramètres
          </button>
        </form>
      )}

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h3 className="font-semibold">Journal d’audit administratif</h3>
        {logs.data?.length ? (
          <div className="space-y-2">
            {logs.data.map((l) => (
              <div key={l.uuid} className="rounded-lg border border-slate-800 p-3 text-xs">
                <div className="font-mono text-emerald-300">{l.action}</div>
                <div className="text-slate-300">
                  Par {l.actor_email ?? "système"} · Cible : {l.target_type} ({l.target_id})
                </div>
                {l.reason && <div className="text-slate-400">Motif : {l.reason}</div>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Aucune action administrative journalisée.</p>
        )}
      </div>
    </section>
  );
}
