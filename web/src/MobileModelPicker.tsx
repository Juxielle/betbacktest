import { useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { modelGroups } from "./prediction/catalog";
import { performanceText, useModelScores, versionScores } from "./useModelScores";

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function MobileModelPicker({ mode, disabled, choose, v2 }: {
  v2?: boolean;
  mode: string;
  disabled: boolean;
  choose: (id: string) => void;
}) {
  const { scores: sessionScores } = useModelScores();
  const scores=versionScores(sessionScores,v2);
  const sheet = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const filter = normalize(query);
  const selected = modelGroups.flatMap(group => group.entries).find(item => item.id === mode);
  const groups = modelGroups.map(group => ({
    title: group.title,
    entries: group.entries.filter(item => normalize(group.title + " " + item.label).includes(filter)),
  })).filter(group => group.entries.length);
  return (
    <div className="model-chooser">
      <button type="button" className="chosen-model" aria-haspopup="dialog"
        disabled={disabled} onClick={() => sheet.current?.showModal()}>
        <span>Modèle de prédiction</span>
        <span>{selected?.label}</span>
        <ChevronDown size={18} />
      </button>
      {scores[mode] && <span>{performanceText(scores[mode])}</span>}
      <dialog className="top-up mobile-menu model-picker" ref={sheet} aria-label="Choisir un modèle"
        onCancel={event => event.stopPropagation()}
        onClose={() => setQuery("")}
        onClick={e => { if (e.target === e.currentTarget) sheet.current?.close(); }}>
        <div className="panel">
          <div className="bar">
            <h2>Choisir un modèle</h2>
            <button type="button" aria-label="Fermer" onClick={() => sheet.current?.close()}><X size={18} /></button>
          </div>
          <input type="search" aria-label="Rechercher un modèle" placeholder="Rechercher un modèle…"
            value={query} onChange={event => { event.stopPropagation(); setQuery(event.target.value); }}
            onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
          <div className="model-options" key={filter}>
            {!groups.length && <p>Aucun modèle trouvé.</p>}
            {groups.map(group => (
              <section key={group.title}>
                <h3>{group.title}</h3>
                {group.entries.map(({ id, label }) => (
                  <button type="button" key={id} aria-pressed={mode === id}
                    onClick={() => { choose(id); sheet.current?.close(); }}>
                    <span>{label}{scores[id] && <small>{performanceText(scores[id])}</small>}</span>
                    {mode === id && <Check size={17} />}
                  </button>
                ))}
              </section>
            ))}
          </div>
        </div>
      </dialog>
    </div>
  );
}
