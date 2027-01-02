import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import "./i18n";
import { App } from "./App";
import { httpClient } from "./shared/api/httpClient";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("opens secondary pages and searches models without losing mobile selections", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: "C", name: "Cup", seasons: ["2025"] }],
  }));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; },
  });
  const fixture = {
    uuid: "match", day: 1, home: "A", away: "B", kickoff_at: "2025-01-01",
    odds: ["1", "X", "2"].map(selection => ({ uuid: selection, provider: "Alpha", odds: "2", selection })),
  };
  const lab = {
    portfolios: [{ uuid: "wallet", currency: "EUR", available_balance: "200" }],
    verified: true, features: {}, matches: [], tickets: [],
  };
  vi.spyOn(httpClient, "get").mockImplementation(async url => ({
    data: { data: url === "/training" ? [fixture] : url === "/tickets" ? { data: [], simulations: [] } : lab },
  }));
  render(<App />);
  fireEvent.click(await screen.findByText("Entraînement"));
  fireEvent.click(await screen.findByRole("button", { name: /1 · Domicile/ }));
  const nav = within(screen.getByRole("navigation"));
  expect(nav.getByRole("button", { name: "Tickets" })).toHaveTextContent("1");
  fireEvent.click(screen.getByLabelText("Jouer avec un modèle"));
  fireEvent.click(screen.getByRole("button", { name: /Modèle de prédiction/ }));
  const picker = within(screen.getByRole("dialog", { name: "Choisir un modèle" }));
  fireEvent.change(picker.getByRole("searchbox"), { target: { value: "v13" } });
  fireEvent.click(picker.getByRole("button", { name: "V13" }));
  expect(screen.getByRole("button", { name: /Modèle de prédiction/ })).toHaveTextContent("V13");
  fireEvent.click(screen.getByText("Annuler"));
  expect(nav.getAllByRole("button")).toHaveLength(4);
  fireEvent.click(nav.getByRole("button", {name:"Tickets"}));
  fireEvent.click(screen.getByRole("button", { name: "Terminés" }));
  expect(screen.getByText("Historique de mes tickets")).toBeVisible();
  expect(httpClient.get).toHaveBeenCalledWith("/tickets", {params: expect.objectContaining({state:"finished"})});
  fireEvent.click(screen.getByRole("button", { name: "Annulés" }));
  expect(screen.getByText("Tickets annulés")).toBeVisible();
  expect(httpClient.get).toHaveBeenCalledWith("/tickets", {params: expect.objectContaining({state:"cancelled"})});
  fireEvent.click(nav.getByRole("button", { name: "Tickets" }));
  expect(screen.getByText("Sélection en cours · 1")).toBeVisible();
  fireEvent.click(screen.getByText("Créer le ticket"));
  fireEvent.change(screen.getByLabelText("Mise virtuelle du ticket 1"), {target: {value: "15"}});
  expect(screen.getByText("Gain potentiel").parentElement).toHaveTextContent("≈ 30.00 EUR");
  fireEvent.click(screen.getByLabelText("Dupliquer le ticket 1"));
  fireEvent.click(screen.getByText("Créer le ticket"));
  fireEvent.click(screen.getByLabelText("Supprimer le ticket 2"));
  expect(screen.getByLabelText("Mise virtuelle du ticket 1")).toHaveValue(15);
});
