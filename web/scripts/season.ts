import { displayedGames, generate } from "../src/prediction/generate";
import { modelGroups, isForecast, needsHistory } from "../src/prediction/catalog";
import { play } from "../engine/play";
import { archivePrices } from "../src/prediction/archivePrices";

type Row = {
  fixture: Omit<Parameters<typeof displayedGames>[0][number], "odds"> & {
    odds: { selection: string; uuid: string; odds: string; provider: string }[];
  };
  score: [number, number];
};

export function prepareSeason(rows: Row[]) {
  const scores = new Map(rows.map(r => [r.fixture.uuid, r.score]));
  // One common book per match. Prefer the market mean, then opening prices.
  const games = displayedGames(rows.map(({ fixture }) => ({ ...fixture, odds: archivePrices(fixture.odds) })));
  if (games.length !== rows.length || scores.size !== rows.length) throw Error("Archive incomplète");
  const batches = Math.ceil(games.length / 40);
  return Array.from({ length: batches }, (_, index) => {
    const matches = games.slice(Math.floor(index * games.length / batches), Math.floor((index + 1) * games.length / batches));
    const start = matches[0].date.slice(0, 10);
    const end = matches.at(-1)!.date.slice(0, 10);
    const history = games.filter(g => Date.parse(g.date) + 86400000 < Date.parse(start))
      .slice(-120).map(g => ({ ...g, score: scores.get(g.id)! }));
    return { start, end, matches, history, scores: matches.map(g => scores.get(g.id)!) };
  });
}

export function replay(rows: Row[]) {
  const ids = modelGroups.flatMap(g => g.entries.map(e => e.id)).filter(id => id !== "meta");
  return prepareSeason(rows).map(({ start, end, matches, history, scores }) => {
    const predictions: Record<string,string[]> = {}, errors: Record<string,string> = {};
    for (const model of ids) {
      const pool = { matches, history: needsHistory(model) ? history : [] };
      try {
        const [ticket] = isForecast(model) ? generate(pool, model, 1, 2)
          : play({ ...pool, model, stake: 10, size: 2, count: 1 });
        if (!ticket || ticket.length !== 2) throw Error("Ticket incomplet");
        predictions[model] = ticket;
      } catch (error) { errors[model] = String(error); }
    }
    return { start, end, matches, predictions, errors, scores };
  });
}
