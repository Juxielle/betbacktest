import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { httpClient } from "./shared/api/httpClient";
import { TrainingMatches } from "./TrainingMatches";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("limits dates to archived matches and groups them by competition", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [{ id: "A", name: "Ligue A", seasons: ["2024"] }],
  }));
  const groups = ["A", "B"].map((id) => ({
    id, name: "Ligue " + id,
    matches: [{ uuid: id, day: 1, odds: [
      { selection: "1", provider: "Alpha" },
      { selection: "1", provider: "Beta" },
    ] }],
  }));
  const get = vi.spyOn(httpClient, "get").mockImplementation(async (url, config) => ({
    data: { data: url === "/training/dates"
      ? ["2023-02-14", "2024-01-03", "2024-05-10", "2024-05-27"]
      : (config?.params as { date?: string })?.date ? groups : groups[0]!.matches },
  }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TrainingMatches render={(m) => <p key={m.uuid}>{m.uuid} {m.odds[0]?.provider}</p>} />
    </QueryClientProvider>,
  );
  await screen.findByLabelText("Compétition");
  fireEvent.click(screen.getByText("Matches par date"));
  const day = await screen.findByLabelText("Jour");
  expect(within(day).getAllByRole("option").map((o) => o.textContent)).toEqual(["10", "27"]);
  const change = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  change("Jour", "10");
  await screen.findByRole("heading", { name: "Ligue B" });
  expect(get).toHaveBeenCalledWith("/training", { params: { date: "2024-05-10" } });
  change("Source des cotes", "Beta");
  for (const group of groups) {
    const heading = screen.getByRole("heading", { name: group.name });
    expect(within(heading.closest("section")!).getByText(group.id + " Beta")).toBeInTheDocument();
  }
  change("Mois", "01");
  expect(day).toHaveValue("03");
  change("Année", "2023");
  expect(screen.getByLabelText("Mois")).toHaveValue("02");
  expect(day).toHaveValue("14");
  fireEvent.click(screen.getByText("Matches par compétition"));
  expect(await screen.findByLabelText("Journée")).toBeInTheDocument();
});
