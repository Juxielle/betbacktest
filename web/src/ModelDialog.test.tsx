import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import "./i18n";
import { App } from "./App";
import { httpClient } from "./shared/api/httpClient";
import { generate } from "./prediction/generate";
import { predictionModes } from "./prediction/types";

const { runEngine, protectedTest } = vi.hoisted(() => ({ runEngine: vi.fn(), protectedTest: vi.fn() }));
vi.mock("./prediction/protectedTest", () => ({ protectedTest }));
vi.mock("./prediction/runEngine", () => ({ runEngine }));

const matches = Array.from({ length: 70 }, (_, i) => ({
  id: String(i), home: "A", away: "B", date: "2025-04-02T10:00:00Z",
  prices: {
    "1": { uuid: "home" + i, odds: "3" },
    X: { uuid: "draw" + i, odds: "4" },
    "2": { uuid: "away" + i, odds: "2" },
  },
}));
const pool = { matches, history: [] };
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each(predictionModes)("generates distinct tickets with %s using market odds when history is missing", mode => {
  // Keep a 20-leg accumulator below the API's maximum combined odds.
  const batch = generate({ ...pool, matches: matches.map(m => ({
    ...m, prices: { ...m.prices, "2": { ...m.prices[2], odds: "1.95" } },
  })) }, mode, 50, 20);
  expect(new Set(batch.map(ticket => [...ticket].sort().join())).size).toBe(50);
  for (const ticket of batch) {
    expect(new Set(ticket).size).toBe(20);
    expect(ticket.every(id => id.startsWith("away"))).toBe(true);
  }
});

it("uses calibrated team form when the historical signal contradicts market odds", () => {
  const history = Array.from({ length: 60 }, (_, i) => ({
    ...matches[0]!, id: "past" + i, score: [3, 0] as [number, number],
    date: new Date(Date.UTC(2025, 1, 1 + i, 10)).toISOString(),
  }));
  const sample = { matches: matches.slice(0, 1), history };
  expect(generate(sample, "market", 1, 1)).toEqual([["away0"]]);
  for (const mode of ["form", "hybrid", "auto"] as const)
    expect(generate(sample, mode, 1, 1)).toEqual([["home0"]]);
});

it("submits the model selection and displays the settled ticket", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [
    { id: "Ligue", name: "Ligue", seasons: ["2025"] },
  ] }));
  vi.stubGlobal("scrollTo", vi.fn());
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; },
  });
  const lab = {
    portfolios: [{ uuid: "wallet", currency: "EUR", available_balance: "50" }],
    verified: true, features: {}, matches: [], tickets: [],
  };
  const fixtures = matches.slice(0, 2).map((m, i) => ({
    uuid: m.id, home: m.home, away: m.away, day: i + 1, kickoff_at: "2025-04-02 10:00:00",
    odds: ["Alpha", "Beta"].flatMap(provider => Object.entries(m.prices).map(([selection, q]) => ({
      selection, provider, odds: q.odds, uuid: provider + q.uuid,
    }))),
  }));
  vi.spyOn(httpClient, "get").mockImplementation(async url => ({
    data: { data: url === "/training" ? fixtures : url === "/training/model-history" ? [] : lab },
  }));
  const post = vi.spyOn(httpClient, "post").mockResolvedValue({
    data: { data: { results: [{ ticket: {
      uuid: "test", currency: "EUR", status: "won", stake: "10", payout: "20",
      created_at: "2025-04-01 12:00:00", total_odds: "2",
      selections: JSON.stringify([{ match_id: "0", label: "A – B", prediction_model: "hybrid",
        actual_score: { home_score: 0, away_score: 1 }, selection: "2", locked_odds: "2", verdict: "won" }]),
    } }] } },
  });
  render(<App />);
  fireEvent.click(await screen.findByText("Entraînement"));
  await screen.findByText("Journée 2");
  fireEvent.change(screen.getByLabelText("Journée"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Source des cotes"), { target: { value: "Beta" } });
  fireEvent.click(await screen.findByLabelText("Jouer avec un modèle"));
  const summary = screen.getByText("1 match sélectionné").parentElement!;
  expect(summary).toHaveTextContent("Ligue · 2025 · J2 · 02/04/2025 · Beta");
  const list = screen.getByLabelText("Matchs sélectionnés");
  expect(list).not.toBeVisible();
  fireEvent.click(summary);
  expect(list).toBeVisible();
  expect(list).toHaveTextContent("A – B");
  expect(list).toHaveTextContent("1X2 · 3 / 4 / 2");
  fireEvent.click(summary);
  expect(list).not.toBeVisible();
  expect(screen.getByLabelText("Nombre de matchs par ticket")).toHaveAttribute("max", "1");
  const count = screen.getByLabelText("Nombre de tickets à générer");
  expect(count).toHaveValue(null);
  expect(screen.getByLabelText("Nombre de matchs par ticket")).not.toBeRequired();
  fireEvent.change(count, { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Objectif"), { target: { value: "gain" } });
  runEngine.mockImplementationOnce(async () => [["Betaaway1"]]);
  fireEvent.change(screen.getByLabelText(/Modèle de prédiction/), { target: { value: "hybrid" } });
  fireEvent.change(screen.getByLabelText("Nombre de matchs par ticket"), { target: { value: "1" } });
  fireEvent.click(screen.getByText("Générer"));
  expect(await screen.findByText("Modèle · Hybride")).toBeInTheDocument();
  expect(runEngine).toHaveBeenCalledWith(expect.objectContaining({ model: "hybrid", goal: "gain", count: 1, size: 1 }));
  expect(screen.getByText("Score réel")).toBeInTheDocument();
  expect(post.mock.calls[0]?.[1]).toMatchObject({ mutations: [{
    portfolio_id: "wallet", stake: "10.00", selections: ["Betaaway1"],
    prediction_model: "hybrid", training: true, instant: true,
  }] });
});

it("submits upcoming games without generating a simulated score", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>[]}));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; },
  });
  const game = {uuid:"match",home:"Rouges",away:"Bleus",kickoff_at:"2030-02-01 12:00:00",
    competitionName:"Ligue des champions",phase:"NS",data_origin:"live_provider",
    odds:Object.entries(matches[0]!.prices).map(([selection,q])=>({...q,selection}))};
  const lab = {portfolios:[{uuid:"wallet",currency:"EUR",available_balance:"50"}],
    verified:true,features:{},matches:[],tickets:[]};
  vi.spyOn(httpClient,"get").mockImplementation(async url=>({data:{data:
    url==="/sports"?{leagues:[],matches:[game],configured:true}:url==="/sync/pull"?lab:[]}}));
  const post=vi.spyOn(httpClient,"post").mockRejectedValue(new Error("test"));
  render(<App/>);
  fireEvent.click(await screen.findByText("Actualité"));
  await screen.findByText("Rouges – Bleus");
  fireEvent.click(screen.getByLabelText("Jouer avec un modèle"));
  expect(screen.queryByText(/Tickets virtuels · Règlement/)).toBeNull();
  expect(screen.getByLabelText(/Montant de la mise/)).toBeRequired();
  const objective = screen.getByLabelText("Objectif");
  const model = screen.getByLabelText(/Modèle de prédiction/);
  expect(screen.getByRole("option", {name:/Auto intelligent V2/})).toBeInTheDocument();
  fireEvent.change(objective, {target:{value:"v2"}});
  expect(objective).toHaveValue("v2");
  expect(model).toHaveValue("meta");
  fireEvent.change(model, {target:{value:"market"}});
  expect(objective).toHaveValue("auto");
  protectedTest.mockResolvedValueOnce({ tickets: [], reason: "Seuil non atteint." });
  fireEvent.change(screen.getByLabelText("Objectif"), {target:{value:"safety"}});
  fireEvent.click(screen.getByText("Générer"));
  expect(await screen.findByText(/Seuil non atteint/)).toBeVisible();
  expect(protectedTest).toHaveBeenCalledWith(expect.objectContaining({goal:"safety",live:true}), ["Ligue des champions"], 50);
  expect(post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Objectif"), {target:{value:"coverage"}});
  runEngine.mockImplementation(async () => [["away0"]]);
  fireEvent.click(screen.getByText("Générer"));
  expect(await screen.findByText(/1 ticket · Mise totale · 10.00 EUR/)).toBeVisible();
  expect(runEngine).toHaveBeenCalledWith(expect.objectContaining({goal:"coverage", count:undefined, maxTickets:5, size:1}));
  expect(post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Objectif"), {target:{value:"profit"}});
  expect(screen.queryByText("Valider")).toBeNull();
  fireEvent.click(screen.getByText("Générer"));
  fireEvent.click(await screen.findByText("Valider"));
  await vi.waitFor(()=>expect(post).toHaveBeenCalled());
  expect(post.mock.calls[0]?.[1]).toMatchObject({mutations:[{
    selections:["away0"],instant:false,training:false,prediction_model:"market"
  }]});
});
