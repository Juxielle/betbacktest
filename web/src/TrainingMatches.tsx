import { httpClient as api } from "./shared/api/httpClient";
import type { Lab } from "./App";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

type Competition = { id: string; name: string; seasons: string[] };
type RenderMatch = (match: Lab["matches"][number]) => ReactNode;

async function readArchive<T>(file: string): Promise<T> {
  const response = await fetch("/history/" + file + ".json", {
    cache: "no-cache",
  });
  if (!response.ok) throw Error("Archive indisponible");
  return response.json();
}

export function TrainingMatches({ render }: { render: RenderMatch }) {
  const [id, setId] = useState("");
  const catalog = useQuery({
    queryKey: ["history", "competitions"],
    queryFn: () => readArchive<Competition[]>("competitions"),
  });
  if (catalog.isPending) return <p>Chargement des compétitions…</p>;
  if (catalog.error)
    return (
      <p role="alert">
        Catalogue indisponible.{" "}
        <button onClick={() => void catalog.refetch()}>Réessayer</button>
      </p>
    );
  const competition = catalog.data.find((c) => c.id === id) ?? catalog.data[0];
  if (!competition) return <p>Aucune compétition disponible.</p>;
  return (
    <CompetitionMatches
      key={competition.id}
      competition={competition}
      catalog={catalog.data}
      select={setId}
      render={render}
    />
  );
}

function CompetitionMatches({
  competition,
  catalog,
  select,
  render,
}: {
  render: RenderMatch;
  competition: Competition;
  catalog: Competition[];
  select: (id: string) => void;
}) {
  const [limit, setLimit] = useState(20);
  const [source, setSource] = useState("");
  const [chosen, setChosen] = useState("");
  const [chosenDay, setDay] = useState(1);
  const season = competition.seasons.includes(chosen)
    ? chosen
    : competition.seasons.at(-1);
  const games = useQuery({
    queryKey: ["training", competition.id, season],
    enabled: !!season,
    queryFn: async () =>
      (
        await api.get("/training", {
          params: { competition: competition.id, season },
        })
      ).data.data as Lab["matches"],
  });
  const all = games.data ?? [];
  const sources = [
    ...new Set(all.flatMap((m) => m.odds.map((q) => q.provider!))),
  ]
    .filter((name) => name !== "Estimation BETLAB")
    .sort();
  const average = sources.find((name) => name.endsWith(" · moyenne"));
  const provider = sources.includes(source) ? source : (average ?? sources[0]);
  const days = [
    ...new Set(all.map((g) => g.day).filter((d) => d != null)),
  ].sort((a, b) => a - b);
  const firstDay = days[0] ?? 1;
  const day = days.includes(chosenDay) ? chosenDay : firstDay;
  const visible = all.filter((g) => g.day === day);
  function prices(m: Lab["matches"][number]) {
    const selected = new Map<string, (typeof m.odds)[number]>();
    // La source choisie prime sur la moyenne, puis sur les estimations.
    for (const name of ["Estimation BETLAB", average, provider]) {
      for (const q of m.odds)
        if (q.provider === name) selected.set(q.selection, q);
    }
    return [...selected.values()];
  }
  return (
    <section className="training">
      <div className="bar">
        <h2>
          {competition.name}
          {season && <> · {season}</>}
        </h2>
        {games.data && (
          <small>
            {all.length} matchs · {days.length} journées
          </small>
        )}
      </div>
      <div className="filters" onChange={() => setLimit(20)}>
        <label>
          Compétition
          <select
            aria-label="Compétition"
            value={competition.id}
            onChange={(e) => select(e.target.value)}
          >
            {catalog.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {!c.seasons.length && " · En attente"}
              </option>
            ))}
          </select>
        </label>
        {season && (
          <>
            <label>
              Saison
              <select
                aria-label="Saison"
                value={season}
                onChange={(e) => {
                  setChosen(e.target.value);
                  setDay(1);
                }}
              >
                {competition.seasons.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Journée
              <select
                aria-label="Journée"
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
              >
                {days.map((d) => (
                  <option key={d} value={d}>
                    Journée {d}
                  </option>
                ))}
              </select>
            </label>
            {!!sources.length && (
              <label>
                Source des cotes
                <select
                  aria-label="Source des cotes"
                  value={provider}
                  onChange={(e) => setSource(e.target.value)}
                >
                  {sources.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
      </div>
      {!season ? (
        <p role="status">
          Aucun calendrier importé pour {competition.name}. Sélectionnez une
          compétition avec des résultats disponibles.
        </p>
      ) : games.error ? (
        <p role="alert">
          Archive indisponible.{" "}
          <button onClick={() => void games.refetch()}>Réessayer</button>
        </p>
      ) : games.isPending ? (
        <p>Chargement des cotes…</p>
      ) : (
        <>
          <p aria-live="polite">
            {visible.length} match{visible.length === 1 ? "" : "s"} · Cotes
            historiques sans horaire vérifié.
          </p>
          {visible.slice(0, limit).map((m) =>
            render({
              ...m,
              odds: prices(m),
            }),
          )}
          {limit < visible.length && (
            <button onClick={() => setLimit(limit + 20)}>
              Afficher plus de matchs
            </button>
          )}
        </>
      )}
    </section>
  );
}
