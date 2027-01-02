import { forecastBooks, rankedTickets } from "../src/prediction/generate";
import { isForecast } from "../src/prediction/catalog";
import { scoreMarkets } from "../src/prediction/scoreMarkets";
import type { ModelTestRequest } from "../src/prediction/request";
import { portfolioEvaluator } from "./allMarkets";
import { gainPlan } from "./gainPlan";
import { play } from "./play";

// Preserve the model's ranking, alternating selections across tickets when
// coverage matters. A second simulation compares this order with the original.
function diversify(pool: string[][], count: number) {
  const used = new Set<string>();
  const pending = pool.slice();
  const ordered: string[][] = [];
  while (pending.length && ordered.length < count) {
    let best = 0, high = -Infinity;
    pending.forEach((ticket, i) => {
      const score = ticket.filter(id => !used.has(id)).length - i / pending.length;
      if (score > high) { best = i; high = score; }
    });
    const [next] = pending.splice(best, 1);
    next.forEach(id => used.add(id));
    ordered.push(next);
  }
  return ordered;
}

export function modelTestPlan(request: ModelTestRequest, allowed?: ReadonlySet<string>): string[][] {
  const { model, goal, rows, matches, stake, risk, history } = request;
  const v15 = model.startsWith("v15-");
  const min = v15 ? 2 : 1;
  const max = Math.min(20, matches.length);
  const limit = Math.min(request.maxTickets ?? Infinity, isForecast(model) ? 50 : v15 ? 20 : 30);
  const count = rows?.length ?? request.count;
  const size = rows ? undefined : request.size;
  const validStake = (amount: number) => Number.isFinite(amount) && amount >= .01 && amount <= 999999999.99;
  if (rows ? rows.some(r => !validStake(r.stake)) : !validStake(stake))
    throw Error("Renseignez une mise positive pour chaque ticket.");
  if (count !== undefined && (!Number.isInteger(count) || count < 1 || count > limit))
    throw Error("Nombre de tickets invalide pour ce modèle.");
  if (max < min || (rows ?? [{ size }]).some(r => r.size !== undefined &&
    (!Number.isInteger(r.size) || r.size < min || r.size > max)))
    throw Error("Nombre de matchs incompatible avec le modèle ou la sélection.");

  const books = isForecast(model) ? forecastBooks(request, model) : matches.map(m => scoreMarkets(m));
  const prices = new Map(books.flat().map(q => [q.uuid, q]));
  const evaluate = portfolioEvaluator(goal);
  const automaticSize = rows ? rows.some(row => row.size === undefined) : size === undefined;
  const lengths = automaticSize ? Array.from({ length: max - min + 1 }, (_, i) => min + i)
    : [size ?? rows![0].size!];
  const counts = count ? [count] : [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 50].filter(n => n <= limit);
  const width = count ?? limit;
  const maxSize = Math.max(...lengths, ...(rows ?? []).map(row => row.size ?? min));
  const ranked = isForecast(model) ? rankedTickets(books,
    goal === "coverage" || goal === "profit" ? Math.min(limit, width * 3) : width, maxSize, goal) : null;
  const groups = new Map<string, string[][]>();
  const finalists: { tickets: string[][]; amounts: number[]; score: number }[] = [];
  function score(tickets: string[][], amounts: number[], iterations: number) {
    const offers = tickets.map(ticket => ticket.map(id => prices.get(id)!));
    const total = amounts.reduce((sum, amount) => sum + Math.round(amount * 100), 0) / 100;
    return evaluate(offers, iterations, total, amounts).score;
  }

  // Rotate the counts to explore both dimensions early for costly models.
  const deadline = performance.now() + 8000;
  let failure: unknown;
  for (let round = 0; round < counts.length; round++) {
    for (const [index, length] of lengths.entries()) {
      if (performance.now() > deadline && finalists.length) break;
      const n = counts[(round + index) % counts.length];
      const amounts = rows?.map(row => row.stake) ?? Array<number>(n).fill(stake);
      const bySize = new Map<number, number[]>();
      for (let i = 0; i < n; i++) {
        const k = rows?.[i].size ?? length;
        if (!bySize.has(k)) bySize.set(k, []);
        bySize.get(k)!.push(i);
      }
      try {
        const tickets: string[][] = [], alternative: string[][] = [];
        for (const [k, indices] of bySize) {
          const amount = Math.max(...indices.map(i => amounts[i]));
          const key = [k, indices.length, amount].join("/");
          if (!groups.has(key)) {
            const batch = ranked ? ranked[k] : play({ matches, history, model, risk, experts: request.experts,
              count: indices.length, size: k, stake: amount }, goal, allowed);
            groups.set(key, batch);
          }
          const batch = groups.get(key)!;
          if (batch.length < indices.length) throw Error("Pas assez de tickets distincts pour cette sélection.");
          const diverse = ranked && (goal === "coverage" || goal === "profit") ? diversify(batch, indices.length) : batch;
          indices.forEach((i, j) => { tickets[i] = batch[j]; alternative[i] = diverse[j]; });
        }
        finalists.push({ tickets, amounts, score: score(tickets, amounts, 512) });
        if (alternative.some((t, i) => t !== tickets[i]))
          finalists.push({ tickets: alternative, amounts, score: score(alternative, amounts, 512) });
      } catch (error) {
        failure = error;
      }
    }
  }
  if (!finalists.length) throw failure ?? Error("Aucune configuration disponible.");
  const compare = (a: typeof finalists[number], b: typeof finalists[number]) =>
    b.score - a.score || a.tickets.length - b.tickets.length;
  const best = finalists.sort(compare).slice(0, 6);
  for (const entry of best) entry.score = score(entry.tickets, entry.amounts, 8192);
  const winner = best.sort(compare)[0];
  if (goal === "gain" && !rows && (!count || automaticSize)) {
    const pool = finalists.flatMap(f => f.tickets).map(t => t.map(id => prices.get(id)!));
    // Also consider combinations of likely outcomes from the same forecast.
    // Ranking solely by single-leg upside tends to discard these too early.
    if (ranked && matches.length > 1) {
      const likely = rankedTickets(books, Math.min(12,width),maxSize);
      for (const k of lengths) for (const ticket of likely[k]) pool.push(ticket.map(id => prices.get(id)!));
    }
    const alternative = gainPlan(pool,limit,stake,stake,count);
    if (alternative && alternative.score > winner.score) return alternative.tickets;
  }
  return winner.tickets;
}
