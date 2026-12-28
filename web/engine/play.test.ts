// @vitest-environment node
import { expect, it } from "vitest";
import { modelGroups, isForecast } from "../src/prediction/catalog";
import { play } from "./play";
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
