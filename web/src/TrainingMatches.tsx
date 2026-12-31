import { httpClient as api } from "./shared/api/httpClient";
import type { Lab } from "./App";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { archivePrices, archiveSource } from "./prediction/archivePrices";

type Competition = { id: string; name: string; seasons: string[] };
type RenderMatch = (match: Lab["matches"][number]) => ReactNode;
type Display = { render: RenderMatch; renderPool?: never } |
  { render?: never; renderPool: (matches: Lab["matches"], filter: string) => ReactNode };

async function readArchive<T>(file: string): Promise<T> {
  const response = await fetch("/history/" + file + ".json", {
    cache: "no-cache",
  });
  if (!response.ok) throw Error("Archive indisponible");
  return response.json();
}

export function TrainingMatches(display: Display) {
  const [byDate, setByDate] = useState(false);
  return (
    <>
      <div className="switches training-mode" role="group" aria-label="Affichage des matchs">
        <button type="button" aria-pressed={!byDate} onClick={() => setByDate(false)}>
          Matches par compétition
        </button>
        <button type="button" aria-pressed={byDate} onClick={() => setByDate(true)}>
          Matches par date
        </button>
      </div>
      {byDate ? <DateMatches {...display} /> : <CompetitionPicker {...display} />}
    </>
  );
}

function CompetitionPicker(display: Display) {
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
      {...display}
    />
  );
}

function CompetitionMatches({
  competition,
  catalog,
  select,
  render,
  renderPool,
}: Display & {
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
  const { cup } = competitionType(competition.id);
  const rounds = new Map(all.map((m) => [m.day, m.round_label?.split(" · Groupe ")[0]]));
  const filterLabel = cup ? "Tour" : "Journée";
  const days = [
    ...new Set(all.map((g) => g.day).filter((d) => d != null)),
  ].sort((a, b) => a - b);
  const firstDay = days[0] ?? 1;
  const day = days.includes(chosenDay) ? chosenDay : firstDay;
  const visible = all.filter((g) => g.day === day);
  const playoffDay = all.find((m) => m.playoff)?.day;
  const { sources, provider, prices } = groupPrices(competition.id, visible, source, !!renderPool);
  return (
    <section className="training">
      <div className="bar">
        <h2>
          {competition.name}
          {season && <> · {season}</>}
        </h2>
        {games.data && (
          <small>
            {all.length} matchs · {days.length - (playoffDay ? 1 : 0)} {cup ? "tours" : "journées"}
            {playoffDay && " + barrage"}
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
              {filterLabel}
              <select
                aria-label={filterLabel}
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
              >
                {days.map((d) => (
                  <option key={d} value={d}>
                    {rounds.get(d) ?? (d === playoffDay ? "Barrage de maintien" : "Journée " + d)}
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
      ) : renderPool ? (
        renderPool(visible.map(m => ({
          ...m, competitionName: competition.name, season, odds: prices(m),
        })), JSON.stringify([competition.id, season, day, provider]))
      ) : (
        <>
          <p aria-live="polite">
            {visible.length} match{visible.length === 1 ? "" : "s"} ·{" "}
            {cup
              ? "Scores à 90 minutes, hors prolongations et tirs au but."
              : "Cotes historiques."}
          </p>
          <div className="fixture-grid">
            {visible.slice(0, limit).map((m) => render({
              ...m, competitionName: competition.name, season, odds: prices(m),
            }))}
          </div>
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

function competitionType(id: string) {
  const international = ["CAN", "World_Cup", "Euro"].includes(id);
  const cup = international || ["Champions_League", "Europa_League"].includes(id);
  return { international, cup };
}

function availableSources(visible: Lab["matches"]) {
  return [
    ...new Set(visible.flatMap((m) => m.odds.map((q) => q.provider))),
  ]
    .filter((name): name is string => !!name && name !== "Estimation BETLAB")
    .sort();
}

function groupPrices(id: string, visible: Lab["matches"], source: string, testing=false) {
  const { international, cup } = competitionType(id);
  const sources = availableSources(visible);
  if (testing && sources.length) sources.unshift(archiveSource);
  const average = sources.find((name) => name.endsWith(" · moyenne"));
  const preferred = [
    ...(international ? ["bwin", "unibet", "bet-at-home"] : []),
    "Bet365 · ouverture",
    "Beat The Bookie · moyenne · clôture",
    "TipsterArea · affichée",
  ];
  const provider = sources.includes(source)
    ? source
    : ((cup ? preferred.find((name) => sources.includes(name)) : average) ??
      visible[0]?.odds[0]?.provider);
  function prices(m: Lab["matches"][number]) {
    if (provider===archiveSource) return archivePrices(m.odds);
    const selected = new Map<string, (typeof m.odds)[number]>();
    if (cup) {
      const names = [...new Set(m.odds.map((q) => q.provider))];
      const fallback = [...preferred, ...names].find((name) =>
        ["1", "X", "2"].every((code) =>
          m.odds.some((q) => q.provider === name && q.selection === code),
        ),
      );
      const active = names.includes(provider) ? provider : fallback;
      for (const q of m.odds) {
        if (["1", "X", "2"].includes(q.selection) &&
            (!selected.has(q.selection) || q.provider === fallback))
          selected.set(q.selection, q);
      }
      for (const q of m.odds)
        if (q.provider === active) selected.set(q.selection, q);
      return [...selected.values()];
    }
    if (m.playoff) {
      for (const q of m.odds)
        if (!selected.has(q.selection)) selected.set(q.selection, q);
    }
    // La source choisie prime sur la moyenne, puis sur les estimations.
    for (const name of ["Estimation BETLAB", average, provider]) {
      for (const q of m.odds)
        if (q.provider === name) selected.set(q.selection, q);
    }
    if (!selected.size) {
      for (const q of m.odds)
        if (q.provider?.endsWith(" · moyenne · clôture"))
          selected.set(q.selection, q);
    }
    return [...selected.values()];
  }
  return { sources, provider, prices };
}

type MatchGroup = { id: string; name: string; matches: Lab["matches"] };

function DateMatches(display: Display) {
  const calendar = useQuery({
    queryKey: ["training", "dates"],
    queryFn: async () => (await api.get("/training/dates")).data.data as string[],
    staleTime: 300_000,
  });
  if (calendar.isPending) return <p>Chargement du calendrier…</p>;
  if (calendar.error) return (
    <p role="alert">
      Calendrier indisponible.{" "}
      <button onClick={() => void calendar.refetch()}>Réessayer</button>
    </p>
  );
  if (!calendar.data.length) return <p>Aucun match disponible.</p>;
  return <CalendarMatches dates={calendar.data} {...display} />;
}

function CalendarMatches({ dates, render, renderPool }: Display & { dates: string[] }) {
  const [chosen, setChosen] = useState("");
  const [source, setSource] = useState("");
  const date = dates.includes(chosen) ? chosen : dates.at(-1)!;
  const year = date.slice(0, 4);
  const month = date.slice(5, 7);
  const day = date.slice(8);
  const years = [...new Set(dates.map((d) => d.slice(0, 4)))].reverse();
  const inYear = dates.filter((d) => d.startsWith(year));
  const months = [...new Set(inYear.map((d) => d.slice(5, 7)))];
  const days = inYear.filter((d) => d.slice(5, 7) === month);
  const games = useQuery({
    queryKey: ["training", "date", date],
    queryFn: async () =>
      (await api.get("/training", { params: { date } })).data.data as MatchGroup[],
  });
  const groups = games.data ?? [];
  const matches = groups.flatMap((group) => group.matches);
  const sources = availableSources(matches);
  if (renderPool && sources.length) sources.unshift(archiveSource);
  const provider = sources.includes(source) ? source : "";

  return (
    <section className="training">
      <div className="filters">
        <label>
          Année
          <select value={year} onChange={(e) =>
            setChosen(dates.find((d) => d.startsWith(e.target.value))!)
          }>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        <label>
          Mois
          <select value={month} onChange={(e) =>
            setChosen(inYear.find((d) => d.slice(5, 7) === e.target.value)!)
          }>
            {months.map((m) => (
              <option key={m} value={m}>
                {new Date(2000, Number(m) - 1, 1).toLocaleString("fr-FR", { month: "long" })}
              </option>
            ))}
          </select>
        </label>
        <label>
          Jour
          <select value={day} onChange={(e) => setChosen([year, month, e.target.value].join("-"))}>
            {days.map((d) => <option key={d} value={d.slice(8)}>{Number(d.slice(8))}</option>)}
          </select>
        </label>
        <label>
          Source des cotes
          <select value={provider} disabled={!sources.length} onChange={(e) => setSource(e.target.value)}>
            <option value="">Automatique par compétition</option>
            {sources.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>
      {games.error ? (
        <p role="alert">
          Archive indisponible.{" "}
          <button onClick={() => void games.refetch()}>Réessayer</button>
        </p>
      ) : games.isPending ? (
        <p>Chargement des cotes…</p>
      ) : renderPool ? (
        renderPool(groups.flatMap(group => {
          const odds = groupPrices(group.id, group.matches, provider, true);
          return group.matches.map(m => ({ ...m, competitionName: group.name, odds: odds.prices(m) }));
        }), JSON.stringify([date, provider]))
      ) : (
        <>
          <p aria-live="polite">
            {matches.length} match{matches.length === 1 ? "" : "s"} ·{" "}
            {groups.length} compétition{groups.length === 1 ? "" : "s"}
          </p>
          {groups.map((group) => {
            const odds = groupPrices(group.id, group.matches, provider);
            return (
              <section key={group.id}>
                <div className="bar">
                  <h2>{group.name}</h2>
                  <small>{odds.provider}</small>
                </div>
                <div className="fixture-grid">
                  {group.matches.map((m) => render({
                    ...m, competitionName: group.name, odds: odds.prices(m),
                  }))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </section>
  );
}
