import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Ranking } from "./ModelRanking";
import { combine, initialExperts, selectExperts, type Report, type Season } from "./prediction/ensemble";

const win = { tickets: 5, won: 4, refunded: 0, returned: 6000, hits: 9, decided: 10 };
const loss = { tickets: 5, won: 2, refunded: 0, returned: 3000, hits: 5, decided: 10 };
const early: Season = {
  label: "Ligue 1", competition: "Ligue_1", season: "2022-2023", start: "2022-08-01", end: "2023-05-12",
  matches: 200, batches: 5, results: { market: win, "dynamic-6": loss, "method-1": win, meta: win },
};
const late = { ...early, competition: "Liga", label: "Liga", season: "2024-2025", start: "2024-08-01", end: "2025-05-12",
  results: { market: loss, "dynamic-6": win, "method-1": loss, meta: win } };
const report: Report = { stakeCents: 1000, size: 2, seasons: [early, late] };

it("counts complete simulations separately from individual tickets", () => {
  const stats = { ...win, tickets: 8, profitable: 2, covered: 3 };
  const season = { ...early, results: { market: stats, meta: { ...loss, tickets: 0, won: 0, returned: 0 } } };
  render(<Ranking report={{ ...report, seasons: [season], ticketCount: 2 }} onTest={vi.fn()} />);
  expect(screen.getByText(/Lots non générés 1/)).toBeInTheDocument();
  expect(screen.getByText(/2\/4 simulations bénéficiaires · 75/)).toBeInTheDocument();
  expect(screen.getByText("Aucun lot généré")).toBeVisible();
});

it("excludes future seasons, unsettled scores and the ensemble itself from expert weights", () => {
  expect(selectExperts(report, "2023-05-13", [])).toEqual(initialExperts);
  const before = selectExperts(report, "2024-10-01", ["Liga"]);
  expect(before).toEqual(selectExperts({ ...report, seasons: [early] }, "2024-10-01", ["Liga"]));
  expect(before.map(e => e.id)).not.toContain("meta");
  expect(selectExperts(report, "2026-01-01", ["Liga"])[0]?.id).toBe("dynamic-6");
  expect(selectExperts(report, "2026-01-01", ["Ligue 1"])[0]?.id).not.toBe("dynamic-6");
});

it("combines weighted votes using at most one displayed selection per match", () => {
  const games = [1, 2].map(i => ({
    id: String(i), date: "2024-10-01", home: "H", away: "A",
    prices: Object.fromEntries(["1", "2", "X"].map(code => [code, { uuid: i + code, odds: "3" }])),
  }));
  const result = combine(games, [
    { id: "a", weight: 4, tickets: [["11", "22"]] },
    { id: "b", weight: 1, tickets: [["12", "21"]] },
    { id: "c", weight: 1, tickets: [["12", "21"]] },
  ], 1, 2);
  expect(result[0]?.sort()).toEqual(["11", "22"]);
});

it("filters the archive ranking and opens the selected model", () => {
  const test = vi.fn();
  render(<Ranking report={report} onTest={test} />);
  fireEvent.change(screen.getByLabelText("Compétition"), { target: { value: "Liga" } });
  expect(screen.getByText(/200 matchs/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Rechercher"), { target: { value: "marche" } });
  const row = screen.getByText("Marché").closest("details")!;
  expect(within(row).getByText(/ROI -40/)).toBeVisible();
  fireEvent.click(screen.getByText("Marché"));
  fireEvent.click(within(row).getByText("Tester ce modèle"));
  expect(test).toHaveBeenCalledWith("market");
  fireEvent.click(screen.getByText("Tester"));
  expect(test).toHaveBeenLastCalledWith("meta");
});
