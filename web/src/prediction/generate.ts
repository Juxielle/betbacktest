import type { Lab } from "../App";
import { prepareForecasts } from "./hybridForecast";
import { matchDay } from "./temporalForm";
import { marketProbability, singles, type HistoricalMatch, type Match, type PredictionMode } from "./types";

import type { Game, Pool } from "./request";
export type { Pool } from "./request";

export function displayedGames(matches: Lab["matches"]): Game[] {
  return matches.flatMap(m => {
    const quote = (key: string) => m.odds.find(q => q.selection === key && Number(q.odds) > 1);
    const home = quote("1"), draw = quote("X"), away = quote("2");
    if (!home || !draw || !away) return [];
    const date = m.kickoff_at.length === 10 ? m.kickoff_at + "T00:00:00Z" : m.kickoff_at.replace(" ", "T") + "Z";
    const prices = { "1": home, X: draw, "2": away, "1X": quote("1X"), X2: quote("X2"), "12": quote("12") };
    return [{ id: m.uuid, home: m.home, away: m.away, date, prices }];
  }).sort((a, b) => a.date.localeCompare(b.date));
}

function fixture({ id, home, away, date, prices }: Game): Match {
  return {
    id, home, away, date, sport: "football", country: "",
    odds: { "1": +prices["1"].odds, X: +prices.X.odds, "2": +prices["2"].odds },
  };
}

export function generate(pool: Pool, mode: PredictionMode, count: number, size: number) {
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
  if (!games[0] || games.length < size)
    throw Error("Pas assez de matchs affichés avec des cotes 1X2.");
  const forecasts = prepareForecasts(games, mode, history, matchDay(games[0]), "day");
  const ranked = forecasts.map((game, i) => {
    const p = game.forecast?.probability ?? marketProbability(game);
    return singles.map(key => ({ uuid: pool.matches[i]!.prices[key].uuid, probability: p[key] }))
      .sort((a, b) => b.probability - a.probability);
  }).sort((a, b) => b[0]!.probability - a[0]!.probability);

  // Keep the best distinct combinations for each ticket length.
  type Candidate = { picks: string[]; probability: number };
  const best = Array.from({ length: size + 1 }, (): Candidate[] => []);
  best[0] = [{ picks: [], probability: 1 }];
  for (const outcomes of ranked) {
    for (let n = size; n > 0; n--) {
      const options = best[n - 1]!.flatMap(previous => outcomes.map(outcome => ({
        picks: [...previous.picks, outcome.uuid],
        probability: previous.probability * outcome.probability,
      })));
      best[n] = best[n]!.concat(options).sort((a, b) => b.probability - a.probability).slice(0, count);
    }
  }
  if (best[size]!.length < count)
    throw Error("Seulement " + best[size]!.length + " tickets distincts possibles avec ces matchs.");
  return best[size]!.map(candidate => candidate.picks);
}
