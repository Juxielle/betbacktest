import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield, Users } from "lucide-react";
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

  const dashboard = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await api.get("/admin/dashboard")).data.data as AdminDashboard,
  });

  const users = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => (await api.get("/admin/users")).data.data as AdminUser[],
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
          Supervision commerciale, gestion des utilisateurs et journal d’audit immuable.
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
