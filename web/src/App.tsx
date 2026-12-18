import { History } from "./History";
import { fields, message } from "./shared/api/forms";
import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Activity,
  RefreshCw,
  LogOut,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { isAxiosError } from "axios";
import { httpClient as api } from "./shared/api/httpClient";
import { appConfig } from "./shared/config/appConfig";
import { Composer } from "./Composer";
import "./lab.css";
const Research = lazy(async () => ({
  default: (await import("./Research")).Research,
}));

type Quote = {
  provider?: string;
  uuid: string;
  selection: string;
  odds: string;
};
type Fixture = {
  uuid: string;
  home: string;
  away: string;
  kickoff_at: string;
  day?: number;
  round_label?: string;
  playoff?: boolean;
  season?: string;
  data_origin: string;
  odds: Quote[];
};
export type Lab = {
  portfolios: {
    uuid: string;
    name: string;
    currency: string;
    available_balance: string;
  }[];
  matches: Fixture[];
  tickets: {
    uuid: string;
    portfolio_id: string;
    currency: string;
    portfolio_name: string;
    created_at: string;
    status: string;
    stake: string;
    total_odds: string;
    selections: string;
    payout: string | null;
  }[];
  strategies: { uuid: string; name: string; rules: string }[];
  backtests: { uuid: string; status: string; created_at: string }[];
  verified: boolean;
  features: Record<string, boolean | number>;
};
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 5000 } },
});
function Workspace() {
  const { t, i18n } = useTranslation();
  const cache = useQueryClient();
  const [register, setRegister] = useState(false);
  const [tab, changeTab] = useState(() =>
    window.location.hash === "#historique" ? "history" : "matches",
  );
  useEffect(() => {
    function onHashChange() {
      if (window.location.hash === "#historique") changeTab("history");
      else
        changeTab((current) => (current === "history" ? "matches" : current));
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  function setTab(value: string) {
    changeTab(value);
    window.history.replaceState(
      null,
      "",
      window.location.pathname +
        window.location.search +
        (value === "history" ? "#historique" : ""),
    );
  }
  const [wallet, setWallet] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, error, refetch, isPending } = useQuery({
    queryKey: ["lab"],
    queryFn: async () => {
      try {
        return (await api.get("/sync/pull")).data.data as Lab;
      } catch (e) {
        if (isAxiosError(e) && e.response?.status === 401) return null;
        throw e;
      }
    },
  });
  const current =
    data?.portfolios.find((p) => p.uuid === wallet) ?? data?.portfolios[0];
  const performance = useQuery({
    queryKey: ["metrics", current?.uuid],
    enabled: tab === "bankroll" && !!current,
    queryFn: async () =>
      (await api.get("/portfolios/" + current?.uuid)).data.data.metrics as {
        roi_pct: string | null;
        yield_pct: string | null;
        max_drawdown_pct: string;
        decided_bets: number;
      },
  });
  const movements = useQuery({
    queryKey: ["ledger", current?.uuid],
    enabled: tab === "bankroll" && !!current,
    queryFn: async () =>
      (await api.get("/portfolios/" + current?.uuid + "/transactions")).data
        .data.data as {
        uuid: string;
        type: string;
        amount: string;
        balance_after: string;
      }[],
  });
  async function act(task: () => Promise<unknown>, success = "") {
    setBusy(true);
    setNote("");
    try {
      await task();
      setNote(success);
      await cache.invalidateQueries();
    } catch (e) {
      setNote(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function auth(e: FormEvent<HTMLFormElement>) {
    const values = fields(e);
    await act(async () => {
      await api.get("/sanctum/csrf-cookie", {
        baseURL: new URL(appConfig.apiBaseUrl, window.location.origin).origin,
      });
      const result = await api.post(
        register ? "/auth/register" : "/auth/login",
        { ...values, platform: "web", password_confirmation: values.password },
      );
      if (result.data.data.token)
        throw Error(
          "Session web indisponible. Vérifiez SANCTUM_STATEFUL_DOMAINS.",
        );
    });
  }
  return (
    <div className="lab">
      <header>
        <strong>
          <Activity />
          {appConfig.appName}
        </strong>
        <small>{t("brand.virtualBadge")}</small>
        <button
          onClick={() =>
            void i18n.changeLanguage(i18n.language === "fr" ? "en" : "fr")
          }
        >
          {i18n.language.toUpperCase()}
        </button>
        {data && (
          <button
            aria-label="Déconnexion"
            onClick={() =>
              void act(async () => {
                await api.post("/auth/logout");
                cache.clear();
                setRegister(false);
                setWallet("");
                setTab("matches");
              })
            }
          >
            <LogOut size={18} />
          </button>
        )}
      </header>
      {note && <p role="status">{note}</p>}
      {error ? (
        <p role="alert">
          {message(error)}{" "}
          <button onClick={() => void refetch()}>Réessayer</button>
        </p>
      ) : isPending ? (
        <p>Chargement…</p>
      ) : !data ? (
        <main className="intro">
          <section>
            <small>01 / LABORATOIRE SPORTIF</small>
            <h1>
              Testez vos idées
              <br />
              sur le terrain <em>virtuel.</em>
            </h1>
            <p>{t("brand.disclaimer")}</p>
          </section>
          <form onSubmit={auth} className="panel">
            <h2>{register ? "Créer mon compte" : "Connexion"}</h2>
            {register && (
              <label>
                Nom
                <input required name="name" />
              </label>
            )}
            <label>
              Adresse e-mail
              <input name="email" type="email" required />
            </label>
            <label>
              Mot de passe
              <input
                required
                name="password"
                type="password"
                minLength={register ? 8 : undefined}
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
            {register && (
              <label>
                <input required name="accept_virtual_terms" type="checkbox" />{" "}
                J’accepte la simulation exclusivement virtuelle.
              </label>
            )}
            <button className="primary" disabled={busy}>
              {register ? "Créer mon compte" : "Accéder au laboratoire"}{" "}
              <ArrowRight size={17} />
            </button>
            <button type="button" onClick={() => setRegister(!register)}>
              {register ? "Déjà inscrit ? Connexion" : "Créer un compte"}
            </button>
          </form>
        </main>
      ) : (
        <main>
          <nav>
            {["matches", "history", "bankroll", "backtesting"].map((k) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  setTab(k);
                  setNote("");
                }}
              >
                {t("nav." + k)}
              </button>
            ))}
            <button
              aria-label="Actualiser"
              onClick={() => void cache.invalidateQueries()}
            >
              <RefreshCw size={17} />
            </button>
          </nav>
          {tab === "history" && <History busy={busy} act={act} />}
          {tab !== "history" && !data.verified && (
            <p>
              <ShieldCheck size={18} /> Confirmez votre adresse avant de valider
              un ticket.{" "}
              <button
                disabled={busy}
                onClick={() =>
                  void act(
                    () => api.post("/email/verification-notification"),
                    "Lien envoyé. Après confirmation, actualisez la page.",
                  )
                }
              >
                Envoyer le lien
              </button>
            </p>
          )}
          {tab !== "history" && current && (
            <div className="bar">
              <select
                aria-label="Portefeuille"
                disabled={busy}
                value={current.uuid}
                onChange={(e) => {
                  setWallet(e.target.value);
                }}
              >
                {data.portfolios.map((p) => (
                  <option key={p.uuid} value={p.uuid}>
                    {p.name}
                  </option>
                ))}
              </select>
              <small>DISPONIBLE</small>
              <b>
                {current.available_balance} {current.currency}
              </b>
            </div>
          )}
          {(tab === "bankroll" || (!current && tab !== "history")) && (
            <div className="columns">
              <section>
                {performance.error && message(performance.error)}
                {performance.data && (
                  <article>
                    <h2>{performance.data.decided_bets} tickets décidés</h2>
                    <div className="bar">
                      <span>
                        ROI <b>{performance.data.roi_pct ?? "—"} %</b>
                      </span>
                      <span>
                        Yield <b>{performance.data.yield_pct ?? "—"} %</b>
                      </span>
                      <span>
                        Drawdown max{" "}
                        <b>{performance.data.max_drawdown_pct} %</b>
                      </span>
                    </div>
                  </article>
                )}
                <h2>Grand livre</h2>
                {movements.error && message(movements.error)}
                {movements.data?.map((m) => (
                  <div className="bar" key={m.uuid}>
                    <span>{m.type}</span>
                    <b>{m.amount}</b>
                    <span>Solde {m.balance_after}</span>
                  </div>
                ))}
                {!current && (
                  <p>Créez un portefeuille pour commencer la simulation.</p>
                )}
              </section>
              <form
                className="panel"
                onSubmit={(e) => {
                  const values = fields(e);
                  void act(async () => {
                    setWallet(
                      (await api.post("/portfolios", values)).data.data.uuid,
                    );
                    setTab("matches");
                  });
                }}
              >
                <h2>Nouveau portefeuille</h2>
                <label>
                  Nom
                  <input name="name" required defaultValue="Principal" />
                </label>
                <label>
                  Capital fictif
                  <input
                    name="initial_capital"
                    type="number"
                    step=".01"
                    min=".01"
                    required
                    defaultValue="1000"
                  />
                </label>
                <select name="currency" aria-label="Devise">
                  <option>EUR</option>
                  <option>XAF</option>
                  <option>USD</option>
                </select>
                <button disabled={busy} className="primary">
                  Créer
                </button>
              </form>
            </div>
          )}
          {data && (
            <Composer
              key={current?.uuid}
              data={data}
              wallet={current}
              visible={tab === "matches"}
              busy={busy}
              act={act}
              showTickets={() => setTab("history")}
            />
          )}
          {tab === "backtesting" && (
            <Suspense fallback={<p>Chargement…</p>}>
              <Research data={data} busy={busy} act={act} />
            </Suspense>
          )}
        </main>
      )}
    </div>
  );
}
export function App() {
  return (
    <QueryClientProvider client={client}>
      <Workspace />
    </QueryClientProvider>
  );
}
