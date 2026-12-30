import type { Offer } from "../src/prediction/scoreMarkets";
import { portfolioEvaluator } from "./allMarkets";

// Build a market benchmark from displayed quotes. Each leg comes from a
// different match. Also try disjoint sets, not just the same leading picks.
export function marketOpportunities(books: Offer[][], budget: number) {
  const candidates: Offer[][] = [];
  const maxOdds = Math.min(999999.9999, 9999999999999 / budget);
  const merit = (q: Offer) => q.probability * Math.log(q.odds);
  const sorted = books.filter(b => b.length).map(book => [...book].sort((a,b) => merit(b)-merit(a)));
  for (const book of sorted) {
    for (const offer of book.slice(0, 3)) if (offer.odds <= maxOdds) candidates.push([offer]);
  }
  for (const rating of [merit, (q: Offer) => q.recovery]) {
    const picks = sorted.map(book => book.reduce((a,b) => rating(a) >= rating(b) ? a : b))
      .sort((a,b) => rating(b)-rating(a));
    for (let size = 2; size <= Math.min(20,picks.length); size++) {
      for (let start = 0; start + size <= picks.length; start += size) {
        const ticket = picks.slice(start,start + size);
        if (ticket.reduce((odds,q) => odds*q.odds,1) <= maxOdds) candidates.push(ticket);
      }
    }
  }
  return candidates;
}

// Compare actual joint outcomes, including overlapping and opposing bets.
// Keep the model's tickets intact. Only their grouping and order can change.
export function gainPlan(pool: Offer[][], limit: number, budget: number, stake?: number, count?: number) {
  const evaluate = portfolioEvaluator("gain");
  function assess(tickets: Offer[][], iterations: number) {
    return stake === undefined ? evaluate(tickets,iterations,budget)
      : evaluate(tickets,iterations,stake*tickets.length,Array<number>(tickets.length).fill(stake));
  }
  const unique = new Map<string,Offer[]>();
  for (const ticket of pool) unique.set(ticket.map(q => q.uuid).sort().join(","),ticket);
  const ranked = [...unique.values()].map(ticket => ({ticket,score:assess([ticket],512).score}))
    .sort((a,b) => b.score-a.score);
  const lengths = new Set<number>();
  const remaining = ranked.filter(({ticket},i) => {
    const fresh = !lengths.has(ticket.length);
    lengths.add(ticket.length);
    return fresh || i < Math.max(32,count ?? 0);
  }).map(r => r.ticket);
  const selected: Offer[][] = [];
  const batches: { tickets: Offer[][]; score: number }[] = [];
  while (remaining.length && selected.length < (count ?? limit)) {
    let best = -Infinity, next = 0;
    for (const [i,ticket] of remaining.entries()) {
      const score = assess([...selected,ticket],512).score;
      if (score > best) { best = score; next = i; }
    }
    selected.push(...remaining.splice(next,1));
    if (!count || count === selected.length) batches.push({ tickets: [...selected], score: best });
  }
  return batches.sort((a,b) => b.score-a.score).slice(0,6)
    .map(batch => assess(batch.tickets,8192)).sort((a,b) => b.score-a.score).at(0);
}
