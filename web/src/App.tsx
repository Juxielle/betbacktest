import { History } from "./History";
import { ModelTests } from "./ModelTests";
import { ModelScoresProvider } from "./ModelScores";
import { fields, message } from "./shared/api/forms";
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Activity,
  RefreshCw,
  Wallet,
  LogOut,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { isAxiosError } from "axios";
import { httpClient as api } from "./shared/api/httpClient";
import { appConfig } from "./shared/config/appConfig";
import { Composer } from "./Composer";
import { MainNav, SectionNav, ProfileMenu } from "./MobileNav";
import { useMobile } from "./useMobile";
import "./lab.css";
import "./mobile.css";
import "./navigation.css";
const ModelRanking = lazy(() => import("./ModelRanking"));
const Research = lazy(async () => ({
  default: (await import("./Research")).Research,
}));
const DashboardPanel = lazy(async () => ({
  default: (await import("./features/dashboard/DashboardPanel")).DashboardPanel,
}));
const ComparatorPanel = lazy(async () => ({
  default: (await import("./features/comparator/ComparatorPanel")).ComparatorPanel,
}));
const ChallengesPanel = lazy(async () => ({
  default: (await import("./features/challenges/ChallengesPanel")).ChallengesPanel,
}));
const SubscriptionPanel = lazy(async () => ({
  default: (await import("./features/subscription/SubscriptionPanel")).SubscriptionPanel,
}));
const AdminPanel = lazy(async () => ({
  default: (await import("./features/admin/AdminPanel")).AdminPanel,
}));

type Quote = {
  source_at?: string;
  age_minutes?: number | null;
  provider?: string;
  uuid: string;
  selection: string;
  odds: string;
};
type Fixture = {
  phase?: string;
  live_home?: number; live_away?: number;
  home_score?: number; away_score?: number; checked_at?: string;
  uuid: string;
  home: string;
  away: string;
  kickoff_at: string;
  day?: number;
  round_label?: string;
  playoff?: boolean;
  season?: string;
  competitionName?: string;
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
  ticket_totals?: {pending:number;finished:number};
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
  const mobile = useMobile();
  const [ticketCount, setTicketCount] = useState(0);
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
    if (mobile || window.scrollY) window.scrollTo(0, 0);
    window.history.replaceState(
      null,
      "",
      window.location.pathname +
        window.location.search +
        (value === "history" ? "#historique" : ""),
    );
  }
  const [creditKey, setCreditKey] = useState("");
  const displayed = useRef(new Map<string, Lab["matches"][number]>());
  const [modelMatches, setModelMatches] = useState<Lab["matches"] | null>(null);
  const creditDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (creditKey) creditDialog.current?.showModal();
  }, [creditKey]);
  function closeCredit() {
    creditDialog.current?.close();
    setCreditKey("");
    setNote("");
  }
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, error, refetch, isPending } = useQuery({
    queryKey: ["lab"],
    refetchInterval: query=>query.state.data ? 60000 : false,
    queryFn: async () => {
      try {
        return (await api.get("/sync/pull")).data.data as Lab;
      } catch (e) {
        if (isAxiosError(e) && e.response?.status === 401) return null;
        throw e;
      }
    },
  });
  const me = useQuery({
    queryKey: ["auth-me"],
    enabled: !!data,
    queryFn: async () => {
      try {
        const res = await api.get("/auth/me");
        return (res?.data?.data?.user as { roles?: string[]; name?:string; email?:string; uuid?:string } | undefined) ?? null;
      } catch {
        return null;
      }
    },
  });
  const isAdmin = Boolean(me.data?.roles?.some((r) => r === "admin" || r === "super_admin"));
  const current = data?.portfolios[0];
  const pending = data?.ticket_totals?.pending ?? data?.tickets.filter(ticket=>ticket.status==="validated").length ?? 0;
  const finished = data?.ticket_totals?.finished;
  const seenKey = current ? "betlab.finished."+current.uuid : "";
  const previous = seenKey ? localStorage.getItem(seenKey) : null;
  const fresh = tab!=="history" && previous!==null && finished!=null ? Math.max(0,finished-Number(previous)) : 0;
  useEffect(()=>{
    if (seenKey && finished!=null && (tab==="history" || previous===null || Number(previous)>finished)) {
      localStorage.setItem(seenKey,String(finished));
    }
  },[seenKey,finished,tab,previous]);
  const testing = tab === "modelTests" || tab === "automaticTests";
  const [selectedModel, selectModel] = useState("market");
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
  function navigate(key: string) {
    setCreditKey("");
    setNote("");
    setTab(key);
  }
  const accountActions = (
    <>
        <button aria-label={data ? "Langue" : undefined}
          onClick={() =>
            void i18n.changeLanguage(i18n.language === "fr" ? "en" : "fr")
          }
        >
          {data && (i18n.language === "fr" ? "Langue · " : "Language · ")}{i18n.language.toUpperCase()}
        </button>
        {data && (
          <button
            aria-label="Déconnexion"
            onClick={() =>
              void act(async () => {
                await api.post("/auth/logout");
                cache.clear();
                setRegister(false);
                setCreditKey("");
                setTab("matches");
              })
            }
          >
            <LogOut size={18} />{(i18n.language === "fr" ? "Déconnexion" : "Sign out")}
          </button>
        )}
    </>
  );
  const navProps={tab,navigate,count:ticketCount,pending,fresh};
  return (
    <div className={data?"lab signed-in":"lab"}>
      <header>
        <strong>
          <Activity />
          {appConfig.appName}
        </strong>
        <small>{t("brand.virtualBadge")}</small>
        {data ? <div className="account-tools">
          <button aria-label="Actualiser" title="Actualiser" onClick={()=>void cache.invalidateQueries()}><RefreshCw size={16}/></button>
          <button className="balance-button" aria-label="Modifier le solde fictif" title="Modifier le solde fictif" aria-haspopup="dialog"
            disabled={busy} onClick={()=>{setNote("");setCreditKey(crypto.randomUUID());}}>
            <Wallet size={17}/>{current ? Number(current.available_balance).toLocaleString("fr-FR",{maximumFractionDigits:2})+" "+current.currency : "Solde"}
          </button>
          <ProfileMenu navigate={navigate} user={me.data} isAdmin={isAdmin}>{accountActions}</ProfileMenu>
        </div> : accountActions}
      </header>
      {note && !creditKey && <p role="status">{note}</p>}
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
        <ModelScoresProvider>
        <main className={mobile?"workspace mobile":"workspace desktop"}>
          <MainNav {...navProps} mobile={mobile}/>
          <div className="workspace-page">
          <SectionNav {...navProps}/>
          {creditKey && (
            <dialog
              ref={creditDialog}
              className="top-up"
              aria-labelledby="credit-title"
              onCancel={(event) => {
                event.preventDefault();
                if (!busy) closeCredit();
              }}
            >
              <form
                className="panel"
                onSubmit={(e) => {
                  const values = fields(e);
                  void act(async () => {
                    await api.put("/portfolios/balance", {
                      amount: values.amount,
                      currency: current?.currency ?? values.currency,
                    }, { headers: { "Idempotency-Key": creditKey } });
                    closeCredit();
                  }, "Solde fictif mis à jour.");
                }}
              >
                <h2 id="credit-title">Modifier le solde fictif</h2>
                {note && <p role="alert">{note}</p>}
                {current ? (
                  <span>Solde actuel · <b>{current.available_balance} {current.currency}</b></span>
                ) : (
                  <label>
                    Devise du portefeuille
                    <select name="currency" disabled={busy}>
                      <option>EUR</option>
                      <option>XAF</option>
                      <option>USD</option>
                    </select>
                  </label>
                )}
                <label>
                  Nouveau solde
                  <input name="amount" type="number" inputMode="decimal" step="0.01"
                    min="0" max="100000000" defaultValue={current?.available_balance}
                    onFocus={(e) => e.currentTarget.select()} required autoFocus disabled={busy} />
                </label>
                <div className="switches">
                  <button className="primary" disabled={busy}>Enregistrer</button>
                  <button type="button" disabled={busy} onClick={closeCredit}>
                    Annuler
                  </button>
                </div>
              </form>
            </dialog>
          )}
          {testing && <ModelTests initialModel={selectedModel} automatic={tab === "automaticTests"} currency={current?.currency ?? "EUR"} />}
          {tab === "models" && (
            <Suspense fallback={<p>Chargement…</p>}>
              <ModelRanking onTest={id => { selectModel(id); navigate("modelTests"); }} />
            </Suspense>
          )}
          {!current && !creditKey && tab !== "history" && !testing && (
            <p>Cliquez sur l’icône du portefeuille pour définir votre solde fictif et commencer à jouer.</p>
          )}
          {(tab === "history" || tab==="pending") && <History key={tab} pending={tab==="pending"} busy={busy} act={act} />}
          {tab !== "history" && !testing && !data.verified && (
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
          {tab === "bankroll" && current && (
              <section className="bankroll">
                <h2>Solde · {current.available_balance} {current.currency}</h2>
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
                    <span>{m.type === "admin_adjustment" ? "Modification du solde" :
                      m.type === "initial_capital" ? "Apport fictif" : m.type}</span>
                    <b>{m.amount}</b>
                    <span>Solde {m.balance_after}</span>
                  </div>
                ))}
              </section>
          )}
          {data && (
            <Composer
              key={current?.uuid}
              data={data}
              wallet={current}
              tab={tab}
              busy={busy}
              act={act}
              navigate={setTab}
              onCount={setTicketCount}
              openModel={()=>{setNote("");setModelMatches([...displayed.current.values()]);}}
              displayed={displayed}
              modelMatches={modelMatches}
              closeModel={() => setModelMatches(null)}
            />
          )}
          {tab === "backtesting" && (
            <Suspense fallback={<p>Chargement…</p>}>
              <Research data={data} busy={busy} act={act} />
            </Suspense>
          )}
          {tab === "dashboard" && (
            <Suspense fallback={<p>Chargement…</p>}>
              <DashboardPanel portfolioUuid={current?.uuid} />
            </Suspense>
          )}
          {tab === "comparator" && (
            <Suspense fallback={<p>Chargement…</p>}>
              <ComparatorPanel
                strategies={data.strategies}
                enabled={Boolean(data.features.strategy_comparison_enabled)}
              />
            </Suspense>
          )}
          {tab === "challenges" && (
            <Suspense fallback={<p>Chargement…</p>}>
              <ChallengesPanel />
            </Suspense>
          )}
          {tab === "subscription" && (
            <Suspense fallback={<p>Chargement…</p>}>
              <SubscriptionPanel />
            </Suspense>
          )}
          {tab === "admin" && isAdmin && (
            <Suspense fallback={<p>Chargement…</p>}>
              <AdminPanel />
            </Suspense>
          )}
          </div>
        </main>
        </ModelScoresProvider>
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
