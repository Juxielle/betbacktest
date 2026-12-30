import type { Game } from "./request";
import { scoreMarkets } from "./scoreMarkets";

export const metaId = "meta";
export type Stats = {
  tickets: number;
  won: number;
  refunded: number;
  returned: number; // cents
  hits: number;
  decided: number;
};
export type Season = {
  competition: string;
  label: string;
  season: string;
  start: string;
  end: string;
  matches: number;
  batches: number;
  results: Record<string, Stats>;
};
export type Report = { stakeCents: number; size: number; seasons: Season[] };
export type Expert = { id: string; weight: number };

export function emptyStats(): Stats {
  return { tickets: 0, won: 0, refunded: 0, returned: 0, hits: 0, decided: 0 };
}

export function sumResults(seasons: Season[]) {
  const totals: Record<string, Stats> = {};
  for (const season of seasons) {
    for (const [id, row] of Object.entries(season.results)) {
      const out = totals[id] ??= emptyStats();
      out.tickets += row.tickets;
      out.won += row.won;
      out.refunded += row.refunded;
      out.returned += row.returned;
      out.hits += row.hits;
      out.decided += row.decided;
    }
  }
  return totals;
}

export const initialExperts: Expert[] = ["hybrid", "dynamic-6", "method-1", "v12-1", "market-0"]
  .map(id => ({ id, weight: 1 }));

// Only completed archives are available, with a full day for settlement.
// Shrink small samples towards neutral performance and cap the ROI contribution.
export function selectExperts(report: Report, before: string, competitions: string[]): Expert[] {
  const past = report.seasons.filter(s => Date.parse(s.end) + 86400000 < Date.parse(before.slice(0, 10)));
  const all = sumResults(past);
  const local = sumResults(past.filter(s => competitions.includes(s.label)));
  function strength(s: Stats) {
    const win = (s.won + .5 * s.refunded + 10) / (s.tickets + 20);
    const accuracy = (s.hits + 20) / (s.decided + 40);
    const roi = (s.returned / report.stakeCents - s.tickets) / (s.tickets + 20);
    return .5 * win + .25 * accuracy + .25 * Math.max(-.5, Math.min(.5, roi));
  }
  const candidates = Object.entries(all).filter(([id, row]) => id !== metaId && row.tickets > 0)
    .map(([id, row]) => {
      const context = local[id];
      const share = context ? context.tickets / (context.tickets + 20) : 0;
      const score = (1 - share) * strength(row) + (context ? share * strength(context) : 0);
      return { id, weight: Math.exp(4 * score) };
    }).sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  const families = new Set<string>();
  const selected: Expert[] = [];
  for (const expert of candidates) {
    const family = expert.id.includes("-") ? expert.id.split("-")[0]! : "forecast";
    if (families.has(family)) continue;
    selected.push(expert);
    families.add(family);
    if (selected.length === 5) break;
  }
  return selected.length >= 2 ? selected : initialExperts;
}

export type Ballot = Expert & { tickets: string[][] };

// Rank only selections actually proposed by the constituent models. Each
// expert has one vote per ticket. A forecast breaks ties between similar votes.
export function combine(matches: Game[], ballots: Ballot[], count: number, size: number) {
  const quotes = new Map(matches.flatMap(m => scoreMarkets(m).map(q =>
    [q.uuid, { match: m.id, probability: q.probability, odds: q.odds }] as const)));
  const seen = new Set<string>();
  const result: string[][] = [];
  for (let i = 0; i < count; i++) {
    const votes = new Map<string, number>();
    let total = 0;
    const originals: string[][] = [];
    for (const ballot of ballots) {
      const ticket = ballot.tickets[i];
      if (!ticket || ticket.length !== size || !ticket.every(id => quotes.has(id))) continue;
      total += ballot.weight;
      originals.push(ticket);
      for (const id of ticket) votes.set(id, (votes.get(id) ?? 0) + ballot.weight);
    }
    if (originals.length < 2) throw Error("Pas assez de modèles ont pu proposer ces tickets.");
    const score = (id: string) => .75 * votes.get(id)! / total + .25 * quotes.get(id)!.probability;
    const ordered = [...votes.keys()].sort((a, b) => score(b) - score(a) || a.localeCompare(b));
    const picked = new Set<string>();
    const consensus = ordered.filter(id => {
      const match = quotes.get(id)!.match;
      if (picked.has(match)) return false;
      picked.add(match);
      return true;
    }).slice(0, size);
    const value = (ticket: string[]) => ticket.reduce((sum, id) => sum + score(id), 0);
    originals.sort((a, b) => value(b) - value(a));
    const ticket = [consensus, ...originals].find(ids => ids.length === size &&
      new Set(ids.map(id => quotes.get(id)!.match)).size === size &&
      ids.reduce((product, id) => product * quotes.get(id)!.odds, 1) <= 999999.9999 &&
      !seen.has([...ids].sort().join(",")));
    if (!ticket) throw Error("Pas assez de combinés distincts pour ce consensus.");
    seen.add([...ticket].sort().join(","));
    result.push(ticket);
  }
  return result;
}
