// Adapter for the generation engines from bet-tickets/src. Only displayed prices are playable.
import type { AutomaticRequest, AutomaticPlan, EngineRequest, Game } from "../src/prediction/request";
import { dynamicModels, gapModes, objectives, type AutomaticGoal } from "../src/prediction/options";
import { defaults, markets, type Config, type Match, type Ticket } from "./types";
import { dynamicEvidence } from "./dynamicEvidence";
import { buildDynamicTickets, dynamicSettings, optimizeDynamicPortfolio } from "./dynamicPortfolio";
import { runGenerationJob } from "./generationJob";
import { dayStart, knownBefore, matchDay } from "./temporalForm";
import { gapWeights } from "./perfectGap";
import { features, generateGapPlans, learnGapPatterns } from "./perfectGapBenchmark";
import { analyzePerfectGap } from "./perfectGapAnalysis";
import type { HistoricalMatch } from "./backtesting";
import { ceilingObjectives, refineCeiling } from "./ceilingRefinement";
import { optimizeCoverage } from "./coverageOptimization";
import { refineAutopsy } from "./autopsyRefinement";
import { exactHitMetrics, refineExactHits } from "./exactHits";
import { searchValidationPortfolio, validationArms } from "./exactHitValidation";
import { simulate } from "./simulation";
import { resultOdds, scoreMarkets } from "../src/prediction/scoreMarkets";
import { gainPlan, marketOpportunities } from "./gainPlan";
import { automaticMarkets, marketSelector, singleSelection, portfolioEvaluator } from "./allMarkets";
import { combine, initialExperts, metaId, type Ballot } from "../src/prediction/ensemble";
import { generate } from "../src/prediction/generate";
import { isForecast, needsHistory } from "../src/prediction/catalog";

function extended(matches: Game[]) {
  return matches.some(({ prices }) => !prices[1] || !prices.X || !prices[2] ||
    Object.keys(prices).some(code => !["1", "X", "2", "1X", "X2", "12"].includes(code)));
}

function fixture(game: Game): Match {
  const { id, home, away, date, prices } = game;
  const odds: Match["odds"] = resultOdds(game);
  for (const market of markets) {
    const quote = prices[market];
    if (quote && Number(quote.odds) > 1) odds[market] = Number(quote.odds);
  }
  return { id, home, away, date, odds, sport: "Football", country: "", league: "", category: "Seniors" };
}

function learnPatterns(records: HistoricalMatch[], config: Config) {
  const days = new Map<string, HistoricalMatch[]>();
  for (const row of records) {
    const date = matchDay(row.match);
    days.set(date, [...days.get(date) ?? [], row]);
  }
  const samples = [...days.values()].filter(rows => rows.length >= config.fixed).slice(-6).flatMap(rows => {
    const pool = rows.map(row => row.match);
    const actual = new Map(rows.map(row => [row.match.id, row.result]));
    const plans = generateGapPlans(pool, config, gapWeights, learnGapPatterns([]).deltas, true, new Set(["Current", "V13"]));
    return plans.flatMap(plan => {
      if (!plan.tickets) return [];
      const diagnosis = analyzePerfectGap(plan.tickets, actual, config, pool, .15);
      return diagnosis.settled ? [{ success: diagnosis.perfect, features: features(diagnosis) }] : [];
    });
  });
  return learnGapPatterns(samples).deltas;
}

function build(request: EngineRequest, matches: Match[]): Ticket[] {
  const { count, size, model, stake } = request;
  const [family, id] = model.split("-");
  const index = Number(id);
  const day = matchDay(matches[0]);
  const records = knownBefore(request.history.map((game): HistoricalMatch => {
    const [home, away] = game.score;
    return { match: fixture(game), result: home === away ? "X" : home > away ? "1" : "2",
      goals: { home, away }, finalAt: new Date(Date.parse(game.date) + 86400000).toISOString() };
  }), dayStart(day));
  const dynamic = { ...dynamicSettings(size, count), stake };
  if (family === "dynamic") {
    return buildDynamicTickets(matches, dynamic, dynamicModels[index], dynamicEvidence, day);
  }
  if (family === "experimental") {
    const initial = buildDynamicTickets(matches, dynamic, "Current", dynamicEvidence, day);
    if (index < 4) return refineCeiling(initial, matches, dynamic, ceilingObjectives[index]);
    if (index === 4) return optimizeCoverage(initial, dynamic).tickets;
    if (index === 5) return refineExactHits(initial, dynamic).tickets;
    if (index >= 9) return refineAutopsy(initial, matches, dynamic, index === 10).tickets;
    const critical = new Map<string, number>();
    if (index === 8) {
      const simulation = simulate([initial], { iterations: 2000, seed: dynamic.seed })[0];
      for (const row of exactHitMetrics(initial, dynamic, simulation).markets)
        critical.set(row.match.id, row.critical);
    }
    return searchValidationPortfolio(initial, dynamic, validationArms[index - 5], critical).tickets;
  }
  if (family === "v15") {
    const result = optimizeDynamicPortfolio(matches, {
      day, displayedRound: true, fixed: { length: size, count }, form: false,
      minimum: stake, maximum: stake, preferred: stake, budget: Math.round(stake * 100) * count / 100,
      objective: objectives[index], risk: request.risk ?? 50, limit: 12,
    }, dynamicEvidence, records);
    return result.candidates[0].tickets;
  }
  if (family === "gap") {
    const name = ["V14-A","V14-B","V14-C","V14-D","V14-E","V14-F","V14-G","V14-H",
      ...gapModes, "Baseline Top1", "Baseline Random"][index];
    const patterns = name === "V14-G" ? learnPatterns(records, dynamic) : learnGapPatterns([]).deltas;
    const only = new Set(["Current", name]);
    if (patterns.selection > .05) only.add("V13");
    const plan = generateGapPlans(matches, dynamic, gapWeights, patterns, true, only).find(p => p.model === name);
    if (!plan?.tickets) throw Error(plan?.error || "Cette variante ne peut pas générer ce lot.");
    return plan.tickets;
  }

  const base = { ...defaults, fixed: size, count, stake, overlap: 100, exposure: 0,
    favorites: 0, outsiders: true, evaluationBudget: 18000, timeBudget: 1500 };
  const configurations: Record<string, Config> = {
    method: { ...base, method: index },
    algorithm: { ...base, algorithm: index },
    profile: { ...base, profile: index },
    market: { ...base, multiMarket: true, marketObjective: index },
    adaptive: { ...base, adaptiveMode: index },
    v11: { ...dynamic, sizeAdaptive: index },
    v12: { ...dynamic, longBuilder: index },
    last: { ...dynamic, lastMile: index },
    v13: { ...dynamic, matchSelection: index },
  };
  const config = configurations[family];
  if (!config) throw Error("Modèle inconnu.");
  const reply = runGenerationJob({ matches, configurations: [config], records, selectedDay: day });
  if ("error" in reply) throw Error(reply.error);
  return reply.tickets[0];
}

export function play(request: EngineRequest, goal?: AutomaticGoal, allowed?: ReadonlySet<string>): string[][] {
  if (request.model === metaId) {
    const ballots: Ballot[] = [];
    for (const expert of request.experts ?? initialExperts) {
      if (expert.id === metaId) continue;
      const member = { ...request, model: expert.id, history: needsHistory(expert.id) ? request.history.slice(-120) : [] };
      try {
        const tickets = isForecast(expert.id)
          ? generate(member, expert.id, request.count, request.size, allowed)
          : play(member, goal, allowed);
        ballots.push({ ...expert, tickets });
      } catch {
        // Some models cannot generate singles or enough distinct combinations.
      }
    }
    return combine(request.matches, ballots, request.count, request.size);
  }
  const multi = !!allowed || extended(request.matches) || (!!goal && goal !== "auto");
  // One fixture may offer far more distinct bets than result-based seeds.
  const single = multi && request.matches.length === 1 && request.size === 1;
  const seeds = build(single ? { ...request, count: 1 } : request, request.matches.map(fixture));
  const tickets = single && seeds.length ? Array<Ticket>(request.count).fill(seeds[0]) : seeds;
  if (tickets.length !== request.count) throw Error("Nombre de tickets insuffisant.");
  if (tickets.some(t => t.picks.length !== request.size || new Set(t.picks.map(p => p.match.id)).size !== request.size))
    throw Error("Le modèle n’a pas trouvé assez de matchs distincts.");
  if (multi) {
    const select = marketSelector(request.matches, goal && goal !== "auto" ? goal :
      request.model === "v15-2" ? "coverage" : "auto", allowed);
    return select(tickets, request.stake).map(picks => picks.map(p => p.uuid));
  }
  return selections(request.matches, tickets);
}

export function automaticPlan({ matches, budget, goal = "auto", singlesOnly }: AutomaticRequest): AutomaticPlan {
  const cents = Math.round(budget * 100);
  if (!Number.isSafeInteger(cents) || cents < 1 || Math.abs(budget * 100 - cents) > .0001)
    throw Error("Mise totale invalide.");
  if (!matches.length) throw Error("Aucun match avec des cotes disponibles.");
  if (matches.length === 1)
    return { model: "market", tickets: [[singleSelection(matches[0], goal)]], stakes: [budget.toFixed(2)] };
  if (singlesOnly) {
    const offers = matches.map(game => {
      const id = singleSelection(game, goal);
      return scoreMarkets(game).find(q=>q.uuid===id)!;
    });
    const rank = (offer:typeof offers[number]) => goal==="gain" ? offer.upside :
      goal==="protect" ? .6*offer.recovery+.4*offer.probability : offer.probability;
    offers.sort((a,b)=>rank(b)-rank(a));
    const evaluate=portfolioEvaluator(goal);
    const candidates=offers.slice(0,Math.min(20,cents)).map((_,i)=>
      evaluate(offers.slice(0,i+1).map(q=>[q]),8192,budget));
    const best=candidates.sort((a,b)=>b.score-a.score)[0];
    return {model:"market",tickets:best.tickets,stakes:best.stakes};
  }
  const pool = matches.map(fixture);
  const evaluate = extended(matches) || goal === "gain" ? automaticMarkets(matches, budget, goal) : undefined;
  const market = goal === "gain" ? gainPlan(marketOpportunities(matches.map(m => scoreMarkets(m)),budget),
    Math.min(20,cents),budget) : undefined;
  const result = optimizeDynamicPortfolio(pool, {
    day: pool.map(matchDay).sort()[0], displayedRound: true, automaticTest: true, goal,
    budget, minimum: .01, maximum: budget, maxMatches: 20,
    objective: "Couverture", risk: 100, form: false, limit: 36,
  }, dynamicEvidence, [], undefined, undefined, evaluate && ((tickets, iterations) => evaluate(tickets, iterations).score));
  const best = result.candidates[0];
  const final = evaluate?.(best.tickets, 8192);
  if (market && final && market.score > final.score)
    return { model: "market", tickets: market.tickets, stakes: market.stakes };
  const stakes = final?.stakes ?? best.tickets.map(t => t.stake.toFixed(2));
  if (stakes.some(s => +s <= 0) || stakes.reduce((sum, s) => sum + Math.round(+s * 100), 0) !== cents)
    throw Error("Répartition de la mise impossible.");
  return {
    model: "dynamic-" + dynamicModels.indexOf(best.configuration.modelId),
    tickets: final?.tickets ?? selections(matches, best.tickets),
    stakes,
  };
}

function selections(matches: Game[], tickets: Ticket[]): string[][] {
  const displayed = new Map(matches.map(m => [m.id, m.prices]));
  const seen = new Set<string>();
  return tickets.map(({ picks }) => {
    if (!picks.length || new Set(picks.map(p => p.match.id)).size !== picks.length)
      throw Error("Le modèle n’a pas trouvé assez de matchs distincts.");
    const ids = picks.map(pick => {
      const price = displayed.get(pick.match.id)?.[pick.market];
      if (!price || Number(price.odds) !== pick.odds) throw Error("Cote indisponible dans les matchs affichés.");
      return price.uuid;
    });
    const key = [...ids].sort().join(",");
    if (seen.has(key)) throw Error("Le modèle n’a pas trouvé assez de tickets distincts.");
    seen.add(key);
    return ids;
  });
}
