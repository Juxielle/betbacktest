import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Bot, CalendarDays, ChartNoAxesCombined, CircleUserRound, CreditCard, PanelLeftClose, PanelLeftOpen, Shield, Ticket, X } from "lucide-react";

const destinations = [
  ["matches", CalendarDays, ["matches"]],
  ["tickets", Ticket, ["tickets","pending","history","cancelled"]],
  ["models", Bot, ["models","modelTests","automaticTests","backtesting","comparator"]],
  ["dashboard", ChartNoAxesCombined, ["dashboard","bankroll","challenges"]],
] as const;

type Props = { tab:string; navigate:(tab:string)=>void; count:number; pending:number; fresh:number };

export function MainNav({ tab,navigate,count,pending,fresh,mobile }:Props & { mobile:boolean }) {
  const {t}=useTranslation();
  const [compact,setCompact]=useState(false);
  const badge=count || fresh || pending;
  return <nav className={mobile?"mobile-nav":"side-nav"+(compact?" compact":"")} aria-label="Navigation">
    {!mobile && <button className="rail-toggle" aria-label={compact?"Développer le menu":"Réduire le menu"} aria-expanded={!compact} onClick={()=>setCompact(!compact)}>
      {compact?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}
    </button>}
    {destinations.map(([key,Icon,pages])=>{
      const title=t("nav."+(key==="dashboard"?"summary":key));
      return <button key={key} title={title} aria-label={title} aria-pressed={pages.some(page=>page===tab)}
        onClick={()=>navigate(key==="tickets" && !count ? fresh?"history":pending?"pending":"tickets":key)}>
        <Icon size={20}/><span>{title}</span>
        {key==="tickets" && badge>0 && <b aria-hidden="true">{badge}</b>}
      </button>;
    })}
  </nav>;
}

export function SectionNav({tab,navigate,count,pending,fresh}:Props) {
  const {t}=useTranslation();
  const group=destinations.find(([, ,pages])=>pages.some(page=>page===tab))?.[0];
  const tests=tab==="modelTests" || tab==="automaticTests";
  const tools=tab==="backtesting" || tab==="comparator";
  function item(page:string,label=page,number=0,active=tab===page) {
    return <button aria-pressed={active} onClick={()=>navigate(page)}>
      {t("nav."+label)}{number>0 && <b>{number}</b>}
    </button>;
  }
  if (group==="tickets") return <div className="section-tabs ticket-sections" role="group" aria-label="Mes tickets">
    {item("tickets","drafts",count)}{item("pending","pending",pending)}{item("history","finished",fresh)}{item("cancelled")}
  </div>;
  if (group==="models") return <>
    <div className="section-tabs" role="group" aria-label={t("nav.models")}>
      {item("models","ranking")}{item(tests?tab:"modelTests","test",0,tests)}{item(tools?tab:"backtesting","tools",0,tools)}
    </div>
    {tests && <div className="mode-tabs" role="group" aria-label="Mode de test">
      {item("modelTests","manual")}{item("automaticTests","automatic")}
    </div>}
    {tools && <div className="mode-tabs" role="group" aria-label="Outils">
      {item("backtesting")}{item("comparator")}
    </div>}
  </>;
  if(group==="dashboard") return <div className="section-tabs" role="group" aria-label={t("nav.summary")}>
    {item("dashboard","overview")}{item("bankroll","portfolio")}{item("challenges")}
  </div>;
  return null;
}

export function ProfileMenu({navigate,isAdmin,children,user}:{navigate:Props["navigate"];isAdmin:boolean;children:ReactNode;user?:{name?:string;email?:string}|null}) {
  const {t}=useTranslation();
  const sheet=useRef<HTMLDialogElement>(null);
  function go(page:string){ sheet.current?.close(); navigate(page); }
  return <>
    <button className="profile-trigger" aria-label={t("nav.profile")} aria-haspopup="dialog" onClick={()=>sheet.current?.showModal()}><CircleUserRound size={23}/></button>
    <dialog className="top-up mobile-menu profile-menu" ref={sheet} aria-labelledby="profile-title" onClick={e=>{if(e.target===e.currentTarget)sheet.current?.close()}}>
      <div className="panel">
        <div className="bar"><h2 id="profile-title">{t("nav.profile")}</h2>
          <button aria-label="Fermer" onClick={()=>sheet.current?.close()}><X size={18}/></button>
        </div>
        {user?.name && <div><b>{user.name}</b><p>{user.email}</p></div>}
        <button onClick={()=>go("subscription")}><CreditCard size={18}/>{t("nav.subscription")}</button>
        {isAdmin && <button onClick={()=>go("admin")}><Shield size={18}/>{t("nav.admin")}</button>}
        <div className="switches">{children}</div>
      </div>
    </dialog>
  </>;
}