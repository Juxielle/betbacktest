import { prepareForecasts } from "./hybridForecast";
import { matchDay } from "./temporalForm";
import { marketProbability, type HistoricalMatch, type Match, type PredictionMode } from "./types";
import { marketRule, resultOdds, scoreMarkets, type Offer } from "./scoreMarkets";
import type { AutomaticGoal } from "./options";

import type { Game, Pool } from "./request";
export type { Pool } from "./request";

type DisplayedFixture = Pick<Game, "home" | "away"> & {
  uuid: string;
  kickoff_at: string;
  odds: { selection: string; uuid: string; odds: string }[];
};

export function displayedGames(matches: DisplayedFixture[]): Game[] {
  return matches.flatMap(m => {
    const prices: Game["prices"] = {};
    for (const { selection, odds, uuid } of m.odds) {
      if (marketRule(selection) && Number.isFinite(+odds) && +odds > +(prices[selection]?.odds ?? 1))
        prices[selection] = { odds, uuid };
    }
    if (!Object.keys(prices).length) return [];
    const date = m.kickoff_at.length === 10 ? m.kickoff_at + "T00:00:00Z" : m.kickoff_at.replace(" ", "T") + "Z";
    return [{ id: m.uuid, home: m.home, away: m.away, date, prices }];
  }).sort((a, b) => a.date.localeCompare(b.date));
}

function fixture(game: Game): Match {
  const { id, home, away, date } = game;
  return {
    id, home, away, date, sport: "football", country: "",
    odds: resultOdds(game),
  };
}

export function forecastBooks(pool: Pool, mode: PredictionMode) {
  const history = pool.history.map((game): HistoricalMatch => {
    const [home, away] = game.score;
    return {
      match: fixture(game),
      result: home === away ? "X" : home > away ? "1" : "2",
      goals: { home, away },
      // Archives have no final whistle timestamps. Wait a full day before using a result.
      finalAt: new Date(Date.parse(game.date) + 86400000).toISOString(),
    };
  });
  const games = pool.matches.map(fixture);
  if (!games[0])
    throw Error("Pas assez de matchs affichés avec des cotes disponibles.");
  const forecasts = prepareForecasts(games, mode, history, matchDay(games[0]), "day");
  return forecasts.map((game, i) => {
    const p = game.forecast?.probability ?? marketProbability(game);
    return scoreMarkets(pool.matches[i]!, p);
  });
}

export function rankedTickets(books: Offer[][], count: number, size: number, goal: AutomaticGoal = "auto") {
  const ranked = books.map(offers => {
    return offers.map(({ uuid, probability, odds, upside, recovery }) => ({
      uuid, odds, probability: goal === "gain" ? upside :
        goal === "protect" ? .6 * recovery + .4 * probability : probability,
    }))
      .sort((a, b) => b.probability - a.probability);
  }).sort((a, b) => b[0]!.probability - a[0]!.probability);

  // Keep the best distinct combinations for each ticket length.
  type Candidate = { picks: string[]; probability: number; odds: number };
  const best = Array.from({ length: size + 1 }, (): Candidate[] => []);
  best[0] = [{ picks: [], probability: 1, odds: 1 }];
  for (const outcomes of ranked) {
    for (let n = size; n > 0; n--) {
      const options = best[n - 1]!.flatMap(previous => outcomes
        .filter(outcome => previous.odds * outcome.odds <= 999999.9999)
        .slice(0, count).map(outcome => ({
        picks: [...previous.picks, outcome.uuid],
        probability: previous.probability * outcome.probability,
        odds: previous.odds * outcome.odds,
      })));
      best[n] = best[n]!.concat(options).sort((a, b) => b.probability - a.probability).slice(0, count);
    }
  }
  return best.map(rows => rows.map(row => row.picks));
}

export function generate(pool: Pool, mode: PredictionMode, count: number, size: number, allowed?: ReadonlySet<string>) {
  if (pool.matches.length < size) throw Error("Pas assez de matchs affichés avec des cotes disponibles.");
  const books = forecastBooks(pool, mode);
  const eligible = allowed ? books.map(book=>book.filter(q=>allowed.has(q.uuid))).filter(book=>book.length) : books;
  const best = rankedTickets(eligible, count, size);
  if (best[size]!.length < count)
    throw Error("Seulement " + best[size]!.length + " tickets distincts possibles avec ces matchs.");
  return best[size]!;
}
