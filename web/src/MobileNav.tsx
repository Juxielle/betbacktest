import { useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CalendarDays, FlaskConical, Bot, Ticket, Ellipsis, History, Wallet, ChartNoAxesCombined, Trophy, X } from "lucide-react";

const mainItems = [
  ["matches", CalendarDays],
  ["modelTests", FlaskConical],
  ["automaticTests", Bot],
  ["tickets", Ticket],
] as const;
const otherItems = [
  ["models", Trophy],
  ["history", History],
  ["bankroll", Wallet],
  ["backtesting", ChartNoAxesCombined],
] as const;

export function MobileNav({ tab, navigate, count, children }: {
  tab: string;
  navigate: (tab: string) => void;
  count: number;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const sheet = useRef<HTMLDialogElement>(null);
  return (
    <>
      <nav className="mobile-nav" aria-label="Navigation">
        {mainItems.map(([key, Icon]) => (
          <button key={key} aria-label={t("nav." + key)} aria-pressed={tab === key}
            onClick={() => navigate(key)}>
            <Icon size={21} />
            {key === "modelTests" ? t("nav.modelsShort") : key === "automaticTests" ? "Auto" : t("nav." + key)}
            {key === "tickets" && count > 0 && <b aria-hidden="true">{count}</b>}
          </button>
        ))}
        <button aria-haspopup="dialog" aria-pressed={otherItems.some(([key]) => key === tab)}
          onClick={() => sheet.current?.showModal()}>
          <Ellipsis size={21} />{t("nav.more")}
        </button>
      </nav>
      <dialog className="top-up mobile-menu" ref={sheet} aria-labelledby="more-title"
        onClick={e => { if (e.target === e.currentTarget) sheet.current?.close(); }}>
        <div className="panel">
          <div className="bar">
            <h2 id="more-title">{t("nav.more")}</h2>
            <button aria-label="Fermer" onClick={() => sheet.current?.close()}><X size={18} /></button>
          </div>
          {otherItems.map(([key, Icon]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => {
              sheet.current?.close();
              navigate(key);
            }}>
              <Icon size={19} />{t("nav." + key)}
            </button>
          ))}
          <div className="switches">{children}</div>
        </div>
      </dialog>
    </>
  );
}
