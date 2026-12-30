import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, CreditCard } from "lucide-react";
import { httpClient as api } from "@/shared/api/httpClient";
import { message } from "@/shared/api/forms";

type Plan = {
  uuid: string;
  slug: string;
  name: string;
  description: string;
  price_monthly: string;
  price_yearly: string;
  currency: string;
  features: Record<string, boolean | number | string>;
};

type SubscriptionInfo = {
  subscription: { uuid: string; status: string; billing_cycle: string } | null;
  effective_plan: Plan | null;
};

type Invoice = {
  uuid: string;
  invoice_number: string;
  total: string;
  currency: string;
  status: string;
  issued_at: string;
};

type NotificationsPayload = {
  unread_count: number;
  items: {
    id: string;
    data: { title?: string; body?: string; category?: string };
    read_at: string | null;
    created_at: string;
  }[];
};

export function SubscriptionPanel() {
  const qc = useQueryClient();
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [coupon, setCoupon] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const plans = useQuery({
    queryKey: ["plans"],
    queryFn: async () => (await api.get("/plans")).data.data as Plan[],
  });

  const currentSub = useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get("/subscription")).data.data as SubscriptionInfo,
  });

  const invoices = useQuery({
    queryKey: ["invoices"],
    queryFn: async () => (await api.get("/invoices")).data.data as Invoice[],
  });

  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications")).data.data as NotificationsPayload,
  });

  async function subscribe(planSlug: string) {
    setBusy(true);
    setNotice("");
    try {
      await api.post(
        "/subscriptions",
        {
          plan_slug: planSlug,
          billing_cycle: planSlug === "free" ? "free" : cycle,
          payment_provider: "sandbox",
          coupon_code: coupon.trim() || null,
        },
        { headers: { "Idempotency-Key": crypto.randomUUID() } },
      );
      setNotice(`Offre "${planSlug}" activée avec succès.`);
      await qc.invalidateQueries();
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    await api.post("/notifications/read-all");
    await qc.invalidateQueries({ queryKey: ["notifications"] });
  }

  const activeSlug = currentSub.data?.effective_plan?.slug ?? "free";

  return (
    <section className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-emerald-400" />
              Abonnement logiciel SaaS
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Les abonnements rémunèrent exclusivement l’accès aux outils logiciels d’analyse — jamais de pari en argent réel.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" aria-pressed={cycle === "monthly"} onClick={() => setCycle("monthly")}>
              Mensuel
            </button>
            <button type="button" aria-pressed={cycle === "yearly"} onClick={() => setCycle("yearly")}>
              Annuel
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            placeholder="Code promo (ex. WELCOME20)"
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
            className="max-w-xs"
          />
          {notice && <span role="status" className="text-xs text-emerald-300">{notice}</span>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {plans.data?.map((plan) => {
            const isCurrent = activeSlug === plan.slug;
            const price = cycle === "yearly" ? plan.price_yearly : plan.price_monthly;
            return (
              <article
                key={plan.slug}
                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                  isCurrent ? "border-emerald-500 bg-emerald-500/10" : "border-slate-800 bg-slate-900/70"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-base">{plan.name}</h3>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-emerald-400">Actif</span>
                    )}
                  </div>
                  <div className="text-2xl font-bold font-mono">
                    {price} {plan.currency}
                    <span className="text-xs font-normal text-slate-400">
                      /{cycle === "yearly" ? "an" : "mois"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{plan.description}</p>
                  <ul className="text-xs text-slate-300 space-y-1 pt-2">
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Portefeuilles : {String(plan.features.max_portfolios ?? 1)}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Backtesting : {plan.features.backtesting_enabled ? "Inclus" : "Non inclus"}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Comparateur : {plan.features.strategy_comparison_enabled ? "Inclus" : "Non inclus"}
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  className={isCurrent ? "" : "primary"}
                  disabled={busy || isCurrent}
                  onClick={() => void subscribe(plan.slug)}
                >
                  {isCurrent ? "Offre actuelle" : `Choisir ${plan.name}`}
                </button>
              </article>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <h3 className="font-semibold">Historique des factures</h3>
          {invoices.data && invoices.data.length > 0 ? (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Numéro</th>
                  <th className="py-2 pr-3">Montant</th>
                  <th className="py-2">Statut</th>
                </tr>
              </thead>
              <tbody>
                {invoices.data.map((inv) => (
                  <tr key={inv.uuid} className="border-b border-slate-800/60">
                    <td className="py-2 pr-3 font-mono">{inv.invoice_number}</td>
                    <td className="py-2 pr-3 font-mono">
                      {inv.total} {inv.currency}
                    </td>
                    <td className="py-2 uppercase text-emerald-400">{inv.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-xs text-slate-400">Aucune facture émise pour le moment.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold flex items-center gap-2">
              <Bell className="h-4 w-4 text-cyan-400" />
              Notifications ({notifications.data?.unread_count ?? 0} non lues)
            </h3>
            {(notifications.data?.unread_count ?? 0) > 0 && (
              <button type="button" onClick={() => void markAllRead()}>
                Tout marquer lu
              </button>
            )}
          </div>
          {notifications.data?.items.length ? (
            <div className="space-y-2">
              {notifications.data.items.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-3 text-xs ${
                    n.read_at ? "border-slate-800 opacity-70" : "border-cyan-500/40 bg-cyan-500/10"
                  }`}
                >
                  <div className="font-semibold">{n.data.title ?? "Notification"}</div>
                  <div className="text-slate-300 mt-0.5">{n.data.body}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">Aucune notification récente.</p>
          )}
        </div>
      </div>
    </section>
  );
}
