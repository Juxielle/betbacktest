import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { Ledger } from "./Ledger";
import { httpClient } from "./shared/api/httpClient";
import { range } from "./periods";

afterEach(() => { vi.restoreAllMocks(); });

it("filters the full ledger, resets pagination and distinguishes a settled loss from a debit", async () => {
  const get = vi.spyOn(httpClient, "get").mockResolvedValue({data:{data:{
    total: 51, last_page: 2,
    data: ["stake_lock", "virtual_win", "virtual_loss"].map((type, i) => ({
      type, uuid: String(i), created_at: "2027-01-01 10:00:00", balance_after: "100",
      amount: ["-10.00", "20.00", "0.00"][i],
    })),
  }}});
  render(<QueryClientProvider client={new QueryClient()}>
    <Ledger wallet={{uuid:"test", currency:"EUR", name:"Test", available_balance:"100"}} />
  </QueryClientProvider>);
  expect(await screen.findByText("-10,00")).toHaveAttribute("data-tone", "negative");
  expect(screen.getByText("+20,00")).toHaveAttribute("data-tone", "positive");
  expect(screen.getByText("0,00")).toHaveAttribute("data-tone", "negative");
  fireEvent.click(screen.getByText("Suivant"));
  await screen.findByText("2 / 2");
  for (const period of ["Aujourd’hui", "Hier", "7 derniers jours", "1 mois", "3 mois", "Tous"]) {
    fireEvent.click(screen.getByText(period));
    await screen.findByText("1 / 2");
    expect(get).toHaveBeenLastCalledWith("/portfolios/test/transactions", {
      params: {page: 1, ...range(period === "Tous" ? "Tout" : period)},
    });
  }
});
