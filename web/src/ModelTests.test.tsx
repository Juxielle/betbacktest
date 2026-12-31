import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import "./i18n";
import { App } from "./App";
import { httpClient } from "./shared/api/httpClient";
import * as engine from "./prediction/runEngine";
import type { ModelTestRequest } from "./prediction/request";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("tests archived matches without a wallet, shows performance and never submits to sync", async () => {
  const plan = vi.fn((request: ModelTestRequest) => Array.from({ length: request.count ?? 1 }, (_, i) =>
    request.matches.slice(0, request.rows?.[i]?.size ?? request.size ?? 1).map(m => m.prices[1]!.uuid)));
  vi.stubGlobal("Worker", class {
    onmessage!: (event: unknown) => void;
    postMessage(request: ModelTestRequest) { this.onmessage({ data: { tickets: plan(request) } }); }
    terminate() {}
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [
    { id: "Ligue", name: "Ligue", seasons: ["2025"] },
  ] }));
  const games = Array.from({ length: 2 }, (_, i) => ({
    uuid: "game" + i, home: "Home " + i, away: "Away " + i, day: i + 1, kickoff_at: "2025-04-02 10:00:00",
    odds: ["Alpha", "Beta"].flatMap(provider => ["1", "X", "2"].map(selection => ({
      selection, provider, odds: selection === "1" ? "2" : "3", uuid: provider + i + selection,
    }))),
  }));
  vi.spyOn(httpClient, "get").mockImplementation(async (url, config) => {
    if (url === "/training/dates") return { data: { data: ["2025-04-02"] } };
    if (url === "/training/model-history") return { data: { data: [] } };
    if (url === "/training") return { data: { data: (config?.params as { date?: string })?.date
      ? [{ id: "Ligue", name: "Ligue", matches: games }] : games } };
    return { data: { data: { portfolios: [], verified: false, matches: [], tickets: [], features: {} } } };
  });
  function response(won: boolean) {
    return { data: { data: [{
      status: won ? "won" : "lost", payout: won ? "20.00" : "0.00", total_odds: "2",
      legs: [{ match_id: "game1", label: "Home 1 – Away 1", training: true, selection: "1",
        actual_score: { home_score: Number(won), away_score: 0 }, locked_odds: "2", verdict: won ? "won" : "lost" }],
    }] } };
  }
  const post = vi.spyOn(httpClient, "post").mockResolvedValueOnce(response(false)).mockResolvedValueOnce(response(true));
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Modèles" }));
  fireEvent.click(screen.getByRole("button", {name:"Tester"}));
  const page = within(screen.getByRole("region", { name: "Tests Modèles" }));
  await page.findByText("Journée 2");
  fireEvent.change(page.getByLabelText("Journée"), { target: { value: "2" } });
  fireEvent.change(page.getByLabelText("Source des cotes"), { target: { value: "Beta" } });
  expect(page.queryByText("Home 1")).toBeNull();
  expect(page.getByRole("option", { name: "Marché" })).toBeInTheDocument();
  expect(page.getByLabelText("Nombre de tickets à générer")).toHaveValue(null);
  expect(page.getByLabelText("Nombre de matchs par ticket")).toHaveValue(null);
  const amount = page.getByLabelText(/Montant de la mise par ticket/);
  expect(amount).toBeRequired();
  fireEvent.change(amount, { target: { value: "" } });
  expect(page.getByText("Générer")).toBeDisabled();
  fireEvent.change(amount, { target: { value: "10" } });
  fireEvent.change(page.getByRole("combobox", { name: "Objectif" }), { target: { value: "coverage" } });
  fireEvent.click(page.getByText("Générer"));
  await page.findByText("Résultats du test");
  expect(plan).toHaveBeenCalledWith(expect.objectContaining({
    count: undefined, size: undefined, goal: "coverage", model: "market", stake: 10,
  }));
  expect(page.getByText(/Marché · 1 ticket · 1 match par ticket · Couverture de tickets/)).toBeVisible();
  expect(post).toHaveBeenNthCalledWith(1, "/training/model-test", { stake: "10.00", tickets: [["Beta11"]] }, expect.anything());
  expect(page.getByText("Score réel")).toBeVisible();
  expect(page.getByRole("option", { name: /Marché · ROI -100.*0\/1/ })).toBeInTheDocument();
  fireEvent.click(page.getByText("Matches par date"));
  const summary = await page.findByText("2 matchs sélectionnés");
  const list = page.getByLabelText("Matchs sélectionnés");
  expect(list).not.toBeVisible();
  fireEvent.click(summary);
  expect(list).toBeVisible();
  expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  fireEvent.click(summary);
  expect(page.queryByText("Résultats du test")).toBeNull();
  expect(page.queryByText("Home 1")).toBeNull();
  fireEvent.change(page.getByLabelText(/Modèle de prédiction/), { target: { value: "form" } });
  fireEvent.change(page.getByRole("combobox", { name: "Objectif" }), { target: { value: "coverage" } });
  fireEvent.change(page.getByLabelText("Nombre de matchs par ticket"), { target: { value: "1" } });
  fireEvent.click(page.getByText("Générer"));
  await page.findByText("Résultats du test");
  expect(post.mock.calls.map(([url]) => url)).toEqual(["/training/model-test", "/training/model-test"]);
  expect(page.getByRole("option", { name: /Forme.*ROI \+100.*1\/1.*100 % de paris justes/ })).toBeInTheDocument();
  expect(page.queryByLabelText("Classement des modèles")).toBeNull();
  fireEvent.change(page.getByLabelText(/Modèle de prédiction/), { target: { value: "market" } });
  fireEvent.change(page.getByLabelText("Nombre de tickets à générer"), { target: { value: "3" } });
  fireEvent.click(page.getByLabelText("Personnaliser par ticket"));
  fireEvent.change(page.getByLabelText("Matchs du ticket 2"), { target: { value: "2" } });
  fireEvent.change(page.getByLabelText("Mise du ticket 2"), { target: { value: "3.45" } });
  fireEvent.change(page.getByLabelText("Mise du ticket 3"), { target: { value: "1.23" } });
  expect(page.getByText(/Mise totale · 14.68/)).toBeVisible();
  post.mockResolvedValueOnce({ data: { data: Array(3).fill(response(false).data.data[0]) } });
  fireEvent.click(page.getByText("Générer"));
  await waitFor(() => expect(post).toHaveBeenLastCalledWith("/training/model-test", {
    tickets: [[expect.any(String)], [expect.any(String), expect.any(String)], [expect.any(String)]],
    stakes: ["10.00", "3.45", "1.23"],
  }, expect.anything()));
  const run = vi.spyOn(engine, "runEngine").mockResolvedValue({
    model: "dynamic-6", tickets: [["Alpha01", "Alpha11"], ["Alpha0X", "Alpha11"]], stakes: ["6.24", "3.77"],
  });
  post.mockResolvedValueOnce({ data: { data: [...response(true).data.data, ...response(false).data.data] } });
  fireEvent.click(screen.getByRole("button", { name: "Automatique" }));
  const auto = within(screen.getByRole("region", { name: "Tests Automatiques" }));
  expect(auto.queryByText("Résultats du test")).toBeNull();
  expect(auto.queryByLabelText(/Modèle de prédiction/)).toBeNull();
  expect(auto.getByLabelText("Matchs sélectionnés")).not.toBeVisible();
  const objective = auto.getByRole("combobox", { name: "Objectif" });
  expect(objective).toHaveValue("auto");
  expect(within(objective).getAllByRole("option")).toHaveLength(10);
  expect(within(objective).getByRole("option",{name:/Auto intelligent V2/})).toBeInTheDocument();
  fireEvent.change(auto.getByLabelText(/Seuil de perte/), { target: { value: "0" } });
  fireEvent.click(auto.getByText("Générer"));
  expect(await auto.findByText(/Aucune mise · limite de perte/)).toBeVisible();
  expect(post).toHaveBeenCalledTimes(3);
  fireEvent.change(auto.getByLabelText(/Seuil de perte/), { target: { value: "" } });
  fireEvent.change(objective, { target: { value: "protect" } });
  expect(auto.queryByText(/Aucune mise/)).toBeNull();
  expect(auto.getByText(/Mise davantage/)).toBeVisible();
  fireEvent.change(auto.getByLabelText(/Mise totale/), { target: { value: "10.01" } });
  fireEvent.click(auto.getByText("Générer"));
  await auto.findByText("Résultats du test");
  expect(run).toHaveBeenCalledWith({ matches: expect.any(Array), budget: 10.01, goal: "protect" });
  expect(post).toHaveBeenLastCalledWith("/training/model-test", {
    tickets: [["Alpha01", "Alpha11"], ["Alpha0X", "Alpha11"]], stakes: ["6.24", "3.77"],
  }, expect.anything());
  expect(auto.getByText(/Modèle retenu · V13 · 2 tickets · 2 matchs par ticket · Protection de la mise/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Avec un modèle" }));
  expect(screen.getByRole("option", { name: /V13 · ROI .*1\/2 tickets gagnés/ })).toBeInTheDocument();
});
