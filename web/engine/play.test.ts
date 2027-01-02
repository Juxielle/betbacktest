// @vitest-environment node
import { expect, it } from "vitest";
import { modelGroups, isForecast } from "../src/prediction/catalog";
import { automaticPlan, play } from "./play";
import { gainPlan, marketOpportunities } from "./gainPlan";
import { scoreMarkets } from "../src/prediction/scoreMarkets";
import { dynamicSettings, mixedTickets, weightedStakes } from "./dynamicPortfolio";
import { makePick } from "./generator";
import { factor, marketRule } from "../src/prediction/scoreMarkets";
import { displayedGames, generate } from "../src/prediction/generate";
import { predictionModes } from "../src/prediction/types";
import { markets } from "./types";
import type { Game } from "../src/prediction/request";

const matches = Array.from({ length: 8 }, (_, i): Game => ({
  id: "id" + i, date: "2024-10-0" + (i % 2 + 1) + "T15:00:00Z",
  home: "Home" + i, away: "Away" + i,
  prices: Object.fromEntries(markets.map((key, j) => [
    key, { uuid: i + ":" + key, odds: String([1.35 + i * .2, 3.6, 5.2 - i * .4, 1.18, 1.9, 1.32][j]) },
  ])) as Game["prices"],
}));

const ids = modelGroups.flatMap(group => group.entries.map(entry => entry.id));
const codes = ["1", "X", "2", "1X", "12", "X2", "DNB_HOME", "DNB_AWAY", "BTTS", "NO_BTTS",
  "OVER_2.75", "UNDER_2.75", "AH_HOME_-3", "AH_AWAY_3", "SCORE_2_1"];
const full = { ...matches[0], prices: Object.fromEntries(codes.map(code => [code, { uuid: code, odds: "2" }])) };
it("passes through displayed selections without inventing prices for missing result markets", () => {
  const odds = codes.slice(3).map(selection => ({ selection, uuid: selection, odds: "2" }));
  const [game] = displayedGames([{ uuid: "game", home: "H", away: "A", kickoff_at: "2026-01-01",
    odds: [...odds, { selection: "X", uuid: "unavailable", odds: "0" }] }]);
  expect(new Set(Object.keys(game.prices))).toEqual(new Set(codes.slice(3)));
  expect(generate({ matches: [game], history: [] }, "market", 1, 1)[0][0]).not.toBe("unavailable");
});
it("can cover more than six markets on a single displayed match", () => {
  const tickets = play({ matches: [full], model: "method-1", size: 1, count: codes.length, stake: 10, history: [] });
  expect(new Set(tickets.flat())).toEqual(new Set(codes));
});
it.each(predictionModes)("considers every family of selections with %s", mode => {
  const tickets = generate({ matches: [full], history: [] }, mode, codes.length, 1);
  expect(new Set(tickets.flat())).toEqual(new Set(codes));
});
it("settles the same 2–1 score consistently across all market families", () => {
  expect(codes.map(code => factor(marketRule(code)!(2, 1), 2))).toEqual(
    [2, 0, 0, 2, 2, 0, 2, 0, 2, 0, 1.5, .5, 1.5, .5, 2]);
  expect(factor(marketRule("DNB_AWAY")!(1, 1), 2)).toBe(1);
});
it("uses only actual offers when no 1X2 market is available", () => {
  const games = matches.slice(0, 4).map(m => ({ ...m, prices: {
    BTTS: { uuid: m.id + ":yes", odds: "1.95" }, NO_BTTS: { uuid: m.id + ":no", odds: "1.91" },
  } }));
  const batch = automaticPlan({ matches: games, budget: 17.31, goal: "coverage" });
  expect(batch.tickets.flat().every(id => /:(yes|no)$/.test(id))).toBe(true);
  expect(batch.stakes.reduce((sum, s) => sum + Math.round(+s * 100), 0)).toBe(1731);
}, 30000);
it("evaluates different lengths and distributes the exact budget without changing the original tickets", () => {
  const config = dynamicSettings(3, 3);
  const picks = matches.map(game => makePick({
    ...game, sport: "Football", league: "", country: "", category: "",
    odds: { 1: 1.6, X: 3.8, 2: 5 },
  }, "1")!);
  const original = [0, 1, 2].map(i => ({
    id: String(i), method: config.method, picks: picks.slice(i, i + 3), stake: 1,
  }));
  const varied = mixedTickets(original, config, [1, 2, 3], true)!;
  const tickets = weightedStakes({
    day: "2024-10-01", minimum: .01, maximum: 10, budget: 10, automaticTest: true,
    objective: "Couverture", risk: 100, form: false, limit: 36,
  }, 10, varied);
  expect(original.map(t => t.picks.length)).toEqual([3, 3, 3]);
  expect(tickets.map(t => t.picks.length)).toEqual([1, 2, 3]);
  expect(new Set(tickets.map(t => t.stake)).size).toBe(3);
  expect(tickets.reduce((sum, t) => sum + Math.round(t.stake * 100), 0)).toBe(1000);
  const allocate = (goal: "coverage" | "protect" | "gain") => weightedStakes({
    day: "2024-10-01", minimum: .01, maximum: 10, budget: 10, automaticTest: true, goal,
    objective: "Couverture", risk: 100, form: false, limit: 36,
  }, 10, varied).map(t => t.stake);
  expect(allocate("coverage")).toEqual([3.34, 3.33, 3.33]);
  expect(allocate("protect")[0]).toBeGreaterThan(tickets[0].stake);
  expect(allocate("gain")[2]).toBeGreaterThan(allocate("gain")[0]);
});
it.each(["auto", "coverage", "protect", "gain", "profit"] as const)("allocates the full automatic budget to displayed selections for %s", goal => {
  const budget = 13.37;
  const plan = automaticPlan({ matches, budget, goal });
  expect(ids).toContain(plan.model);
  expect(plan.tickets.length).toBeGreaterThan(0);
  expect(plan.stakes).toHaveLength(plan.tickets.length);
  expect(plan.stakes.every(stake => +stake >= .01)).toBe(true);
  expect(plan.stakes.reduce((sum, s) => sum + Math.round(+s * 100), 0)).toBe(Math.round(budget * 100));
  const quotes = matches.flatMap(m => Object.values(m.prices).map(q => q.uuid));
  for (const ticket of plan.tickets) {
    expect(new Set(ticket.map(id => id.split(":")[0])).size).toBe(ticket.length);
    for (const id of ticket) expect(quotes).toContain(id);
  }
}, 30000);
it("handles one match and rejects an empty automatic selection", () => {
  expect(automaticPlan({ matches: matches.slice(0, 2), budget: .01 }).stakes).toEqual(["0.01"]);
  expect(automaticPlan({ matches: matches.slice(0, 1), budget: 12.34 }))
    .toEqual({ model: "market", tickets: [["0:1X"]], stakes: ["12.34"] });
  expect(automaticPlan({ matches: matches.slice(0, 1), budget: 12.34, goal: "gain" }).tickets)
    .toEqual([["0:2"]]);
  expect(() => automaticPlan({ matches: [], budget: 1 })).toThrow();
});
it("can mix singles and combinations when the automatic gain opportunities change", () => {
  const books = Array.from({length: 6}, (_,i) => scoreMarkets({
    ...matches[i], id: "m"+i,
    prices: Object.fromEntries(["1","X","2"].map((code,j) =>
      [code,{uuid:i+":"+code,odds:String([1.25,5,9][j])}])),
  }));
  const pool = marketOpportunities(books,10);
  const plan = gainPlan(pool,20,10)!;
  expect(new Set(plan.tickets.map(t => t.length)).size).toBeGreaterThan(1);
  expect(plan.stakes.reduce((n,s) => n + Math.round(+s*100),0)).toBe(1000);
  expect(gainPlan(pool,1,.01)?.stakes).toEqual(["0.01"]);
});
it("keeps saved model ids unique", () => {
  expect(new Set(ids).size).toBe(ids.length);
});
it.each(ids.filter(id => !isForecast(id)))("generates a ticket with %s using displayed odds", model => {
  const tickets = play({ model, matches, history: [], count: 1, size: 3, stake: 10 });
  expect(tickets).toHaveLength(1);
  const picks = tickets[0];
  expect(new Set(picks.map(id => id.split(":")[0])).size).toBe(3);
  const quotes = matches.flatMap(match => Object.values(match.prices).map(q => q.uuid));
  for (const pick of picks) expect(quotes).toContain(pick);
  const extended = matches.map(m => ({ ...m, prices: {
    ...m.prices, "OVER_0.5": { uuid: m.id + ":goals", odds: "1.09" },
  } }));
  const [ticket] = play({ model, matches: extended, history: [], count: 1, size: 3, stake: 10 });
  expect(ticket.some(id => id.endsWith(":goals"))).toBe(true);
}, 15000);

it.each(["coverage","protect","profit","gain"] as const)("allocates the exact live budget on a singles-only plan for %s",goal=>{
  const plan=automaticPlan({matches,budget:10.03,goal,live:true,singlesOnly:true});
  expect(plan.stakes.reduce((sum,s)=>sum+Math.round(+s*100),0)).toBe(1003);
  expect(plan.tickets.every(t=>t.length===1)).toBe(true);
  expect(new Set(plan.tickets.flat()).size).toBe(plan.tickets.length);
});
