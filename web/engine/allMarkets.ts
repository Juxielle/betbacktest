import type { Game } from "../src/prediction/request";
import type { AutomaticGoal } from "../src/prediction/options";
import { scoreMarkets, type Offer } from "../src/prediction/scoreMarkets";
import { allocateStakes } from "./dynamicPortfolio";
import { randomSource } from "./random";
import { singles, type Market, type Ticket } from "./types";

function value(offer: Offer, goal: AutomaticGoal) {
  if (goal === "gain") return offer.upside;
  if (goal === "protect") return .6 * offer.recovery + .4 * offer.probability;
  return offer.probability;
}

export function singleSelection(game: Game, goal: AutomaticGoal) {
  const offers = scoreMarkets(game).sort((a, b) => value(b, goal) - value(a, goal));
  if (!offers.length) throw Error("Aucune cote disponible.");
  return offers[0].uuid;
}

// Keep each model's match choices. Prefer markets winning in its predicted
// scenarios, while considering the whole displayed book for each match.
export function marketSelector(games: Game[], goal: AutomaticGoal = "auto", allowed?: ReadonlySet<string>) {
  const byId = new Map(games.map(g => [g.id, g]));
  const books = new Map<string, Offer[]>();
  function ranked(id: string, market: Market, used: Map<string, number>) {
    if (!books.has(id)) {
      // Keep the full book for probability estimation, then restrict playable outcomes.
      const book = scoreMarkets(byId.get(id)!);
      books.set(id, allowed ? book.filter(q => allowed.has(q.uuid)) : book);
    }
    return books.get(id)!.map(offer => {
      const joint = singles.reduce((sum, key) => sum + (market.includes(key) ? offer.wins[key] : 0), 0);
      const alignment = joint / Math.max(offer.probability, 1e-10);
      const repeat = used.get(offer.uuid) ?? 0;
      const score = value(offer, goal) * (.75 + .25 * alignment) /
        (1 + repeat * (goal === "coverage" ? .65 : .12));
      return { offer, score };
    }).sort((a, b) => b.score - a.score);
  }

  return (tickets: Ticket[], stake: number) => {
    const seen = new Set<string>();
    const used = new Map<string, number>();
    const maxOdds = Math.min(999999.9999, 9999999999999 / stake);
    return tickets.map(ticket => {
      const legs = ticket.picks.map(p => ranked(p.match.id, p.market, used));
      if (legs.some(options => !options.length)) throw Error("Aucune cote disponible pour ce match.");
      const remaining = Array<number>(legs.length + 1).fill(1);
      for (let i = legs.length - 1; i >= 0; i--)
        remaining[i] = remaining[i + 1] * Math.min(...legs[i].map(q => q.offer.odds));
      let choices = [{ picks: [] as Offer[], odds: 1, score: 1 }];
      const width = 1 + seen.size;
      for (const [i, options] of legs.entries()) {
        choices = choices.flatMap(prev => options
          .filter(q => prev.odds * q.offer.odds * remaining[i + 1] <= maxOdds)
          .slice(0, width)
          .map(q => ({ picks: [...prev.picks, q.offer], odds: prev.odds * q.offer.odds, score: prev.score * q.score })))
          .sort((a, b) => b.score - a.score).slice(0, width);
      }
      for (const { picks } of choices) {
        const key = picks.map(p => p.uuid).sort().join(",");
        if (seen.has(key)) continue;
        seen.add(key);
        for (const p of picks) used.set(p.uuid, (used.get(p.uuid) ?? 0) + 1);
        return picks;
      }
      throw Error("Pas assez de tickets distincts dans les limites de cote et de mise.");
    });
  };
}

// Each match has one simulated score per draw, shared by every ticket and
// every candidate portfolio. Asian lines use the same factors as settlement.
export function portfolioEvaluator(goal: AutomaticGoal) {
  const draws = new Map<string, Uint16Array>();
  function scenarios(offer: Offer) {
    if (!draws.has(offer.match)) {
      let seed = 42;
      for (const c of offer.match) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
      const random = randomSource(seed);
      let sum = 0;
      const cdf = offer.scores.map(s => sum += s.mass);
      draws.set(offer.match, Uint16Array.from({ length: 8192 }, () => {
        const u = random();
        let i = 0;
        while (i < cdf.length - 1 && cdf[i] < u) i++;
        return i;
      }));
    }
    return draws.get(offer.match)!;
  }

  function evaluate(tickets: Offer[][], iterations: number, budget: number, fixed?: number[]) {
    const stats = tickets.map(picks => {
      const payouts = new Float64Array(iterations).fill(1);
      let odds = 1;
      for (const pick of picks) {
        const indices = scenarios(pick);
        for (let i = 0; i < iterations; i++) payouts[i] *= pick.factors[indices[i]];
        odds *= pick.odds;
      }
      const chance = payouts.reduce((n, payout) => n + Number(payout > 1), 0) / iterations;
      return { chance, odds, payouts };
    });
    const amounts = fixed ?? allocateStakes({ minimum: .01, maximum: budget, goal }, budget, stats);
    const cost = Math.round(budget * 100);
    let covered = 0, profit = 0, recovered = 0, utility = 0, wiped = 0, sum = 0, squares = 0;
    for (let i = 0; i < iterations; i++) {
      let gross = 0, won = false;
      for (let j = 0; j < stats.length; j++) {
        const payout = stats[j].payouts[i];
        gross += Math.round(amounts[j] * 100 * (Math.round(payout * 10000) / 10000));
        if (payout > 1) won = true;
      }
      if (won) covered++;
      if (gross > cost) profit++;
      if (gross >= cost) recovered++;
      if (!gross) wiped++;
      sum += gross / cost;
      squares += (gross / cost) ** 2;
      // Compare portfolios per unit staked. Reward net upside with diminishing
      // returns and account for partial and total losses in the same draw.
      if (goal === "gain") {
        const ratio = gross / cost;
        utility += Math.log1p(ratio) + Math.log(Math.max(1, ratio));
      }
    }
    const score = goal === "coverage" ? covered / iterations
      : goal === "gain" ? utility / iterations
      : goal === "protect" ? .7 * recovered / iterations + .3 * Math.max(...stats.map(s => s.chance))
      : goal === "profit" ? profit / iterations
      : (.7 * profit + .3 * covered) / iterations;
    const risk = { profit: profit/iterations, recovery: recovered/iterations, totalLoss: wiped/iterations,
      volatility: Math.sqrt(Math.max(0,squares/iterations-(sum/iterations)**2)) };
    return { score, risk, tickets: tickets.map(t => t.map(p => p.uuid)), stakes: amounts.map(s => s.toFixed(2)) };
  }
  return evaluate;
}

export function automaticMarkets(games: Game[], budget: number, goal: AutomaticGoal) {
  const select = marketSelector(games, goal);
  const evaluate = portfolioEvaluator(goal);
  return (seeds: Ticket[], iterations: number) => evaluate(select(seeds, budget), iterations, budget);
}
