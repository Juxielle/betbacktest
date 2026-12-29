// @vitest-environment node
import { expect, it } from "vitest";
import { modelGroups, isForecast } from "../src/prediction/catalog";
import { automaticPlan, play } from "./play";
import { dynamicSettings, mixedTickets, weightedStakes } from "./dynamicPortfolio";
import { makePick } from "./generator";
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
    .toEqual({ model: "market", tickets: [["0:1"]], stakes: ["12.34"] });
  expect(automaticPlan({ matches: matches.slice(0, 1), budget: 12.34, goal: "gain" }).tickets)
    .toEqual([["0:2"]]);
  expect(() => automaticPlan({ matches: [], budget: 1 })).toThrow();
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
}, 15000);
