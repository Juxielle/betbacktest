// @vitest-environment node
import { expect, it } from "vitest";
import { modelTestPlan } from "./modelTestPlan";
import type { ModelTestRequest } from "../src/prediction/request";

const request: ModelTestRequest = {
  model: "market", goal: "auto", stake: 2.35, risk: 50, history: [],
  matches: Array.from({ length: 4 }, (_, i) => ({
    id: String(i), date: "2025-01-01T13:00:00Z", home: "H" + i, away: "A" + i,
    prices: Object.fromEntries(["1", "X", "2", "BTTS", "NO_BTTS"].map((code, j) => [
      code, { uuid: i + ":" + code, odds: String([1.6 + i * .1, 3.6, 5, 1.85, 2][j]) },
    ])),
  })),
};

it.each([{}, { count: 3 }, { size: 2 }, { count: 3, size: 2 }])("respects supplied dimensions %j", options => {
  const input = { ...request, ...options };
  const tickets = modelTestPlan(input);
  expect(tickets.length).toBeGreaterThan(0);
  expect(tickets.length).toBeLessThanOrEqual(50);
  if (input.count) expect(tickets).toHaveLength(input.count);
  expect(new Set(tickets.map(t => [...t].sort().join())).size).toBe(tickets.length);
  for (const ticket of tickets) {
    if (input.size) expect(ticket).toHaveLength(input.size);
    expect(ticket.length).toBeGreaterThan(0);
    expect(new Set(ticket.map(id => id.split(":")[0])).size).toBe(ticket.length);
  }
});

it("keeps individual constraints and refuses missing stakes", () => {
  const tickets = modelTestPlan({ ...request, count: 3,
    rows: [{ stake: 1, size: 2 }, { stake: 2 }, { stake: 3, size: 1 }] });
  expect(tickets).toHaveLength(3);
  expect(tickets[0]).toHaveLength(2);
  expect(tickets[2]).toHaveLength(1);
  expect(() => modelTestPlan({ ...request, stake: 0 })).toThrow(/mise/);
  expect(() => modelTestPlan({ ...request, rows: [{ stake: 0 }] })).toThrow(/mise/);
});

it("adapts both free dimensions to the displayed prices for gain", () => {
  function selection(odds: number[]) {
    return Array.from({ length: 6 }, (_,i) => ({
      ...request.matches[0], id: "m"+i, home: "h"+i, away: "a"+i,
      prices: Object.fromEntries(["1","X","2"].map((code,j) =>
        [code,{ uuid: i+":"+code, odds: String(odds[j]) }])),
    }));
  }
  const input = { ...request, goal: "gain" as const, stake: 2, matches: selection([1.6,3.6,5]) };
  const singles = modelTestPlan(input);
  const combined = modelTestPlan({ ...input, matches: selection([1.5,4.5,8]) });
  expect(singles).toHaveLength(1);
  expect(combined.length).toBeGreaterThan(1);
  expect(combined.some(ticket => ticket.length > 1)).toBe(true);
  expect(modelTestPlan({ ...input, count: 4 })).toHaveLength(4);
  expect(modelTestPlan({ ...input, size: 3 }).every(t => t.length === 3)).toBe(true);
  expect(modelTestPlan({ ...input, rows: [{size: 1,stake: 1},{size: 3,stake: 2}] })
    .map(t => t.length)).toEqual([1,3]);
});

it("changes decisions by goal and keeps V15 constraints", () => {
  const single = { ...request, matches: request.matches.slice(0, 1) };
  expect(modelTestPlan({ ...single, goal: "coverage" }).length).toBeGreaterThan(1);
  expect(modelTestPlan({ ...single, count: 1, goal: "gain" })).not.toEqual(
    modelTestPlan({ ...single, count: 1, goal: "protect" }));
  expect(() => modelTestPlan({ ...single, model: "v15-0" })).toThrow(/matchs/);
  const batch = modelTestPlan({ ...request, model: "dynamic-6", count: 2, goal: "profit" });
  expect(batch).toHaveLength(2);
}, 15000);

it("limits automatic ticket counts to the affordable stake", () => {
  for (const goal of ["coverage", "gain"] as const) {
    expect(modelTestPlan({ ...request, goal, maxTickets: 1 })).toHaveLength(1);
  }
});
