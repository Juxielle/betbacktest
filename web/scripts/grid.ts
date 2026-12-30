import { play } from "../engine/play";
import { generate } from "../src/prediction/generate";
import { modelGroups, isForecast, modelLabel, needsHistory } from "../src/prediction/catalog";
import { metaId, selectExperts, combine, emptyStats, type Report } from "../src/prediction/ensemble";
import { marketRule } from "../src/prediction/scoreMarkets";
import { prepareSeason } from "./season";

export { prepareSeason };
export const models = modelGroups.flatMap(g => g.entries.map(({id}) => ({ id, name: modelLabel(id) })));
type Batch = ReturnType<typeof prepareSeason>[number];

export function simulate(batch: Batch, report: Report, label: string, count: number, size: number) {
  const { matches, history, start, scores } = batch;
  const predictions = new Map<string, string[][]>();
  const errors: Record<string,string> = {};
  const stake = report.stakeCents / 100;
  for (const {id} of models) {
    if (id === metaId) continue;
    const pool = { matches, history: needsHistory(id) ? history : [] };
    try {
      const tickets = isForecast(id) ? generate(pool, id, count, size)
        : play({ ...pool, stake, size, count, model: id });
      predictions.set(id, tickets);
    } catch (error) { errors[id] = String(error); }
  }
  const ballots = selectExperts(report, start, [label])
    .filter(e => predictions.has(e.id)).map(e => ({...e, tickets: predictions.get(e.id)!}));
  try {
    predictions.set(metaId, combine(matches, ballots, count, size));
  } catch (error) { errors[metaId] = String(error); }

  // Only evaluate archived scores after all models have made their predictions.
  // Factors are exact multiples of 1/20000, including Asian half wins.
  const quotes = new Map(matches.flatMap((m, i) => Object.entries(m.prices).map(([code,q]) => {
    const margin = marketRule(code)!(...scores[i]);
    const odds = BigInt(Math.round(+q.odds * 10000));
    const factor = margin > 1 ? 2n*odds : margin === 1 ? odds+10000n :
      margin === 0 ? 20000n : margin === -1 ? 10000n : 0n;
    return [q.uuid, { i, margin, factor, odds }] as const;
  })));
  const scale = 20000n ** BigInt(size);
  const results = Object.fromEntries(models.map(({id}) => {
    const stats = { ...emptyStats(), profitable: 0, covered: 0 };
    const tickets = predictions.get(id);
    if (tickets) {
      const unique = new Set(tickets.map(t => [...t].sort().join(",")));
      if (tickets.length !== count || unique.size !== count) throw Error("Lot invalide " + id);
      for (const ticket of tickets) {
        const legs = ticket.map(uid => quotes.get(uid)!);
        if (ticket.length !== size || new Set(legs.map(q => q.i)).size !== size)
          throw Error("Sélections incompatibles " + id);
        let product = 1n, potential = 1n;
        for (const leg of legs) {
          stats.decided += Number(leg.margin !== 0);
          stats.hits += Number(leg.margin > 0);
          product *= leg.factor;
          potential *= 2n * leg.odds;
        }
        if ((potential * 10000n + scale / 2n) / scale > 9999999999n) {
          errors[id] = "Cote totale hors limite";
          return [id, { ...emptyStats(), profitable: 0, covered: 0 }];
        }
        const multiplier = (product * 10000n + scale / 2n) / scale;
        const payout = Number((BigInt(report.stakeCents) * multiplier + 5000n) / 10000n);
        stats.tickets++;
        stats.returned += payout;
        stats.won += Number(payout > report.stakeCents);
        stats.refunded += Number(payout === report.stakeCents);
      }
      stats.profitable = Number(stats.returned > count * report.stakeCents);
      stats.covered = Number(stats.won > 0);
    }
    return [id, stats];
  }));
  return { count, size, results, errors };
}
