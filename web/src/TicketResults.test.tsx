import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { SimulationResults } from "./TicketResults";

it("adds only missed payouts from lost tickets, rounded individually, without changing the balance", () => {
  const ticket = {
    stake: "1.00", currency: "EUR", total_odds: "2.0050", selections: "[]",
    portfolio_name: "Test", status: "lost", payout: "0.00",
  };
  render(<SimulationResults onReset={() => {}} results={[
    { ticket }, { ticket },
    { ticket: { ...ticket, status: "won", payout: "2.01" } },
    { ticket: { ...ticket, status: "refunded", payout: "1.00" } },
  ]} />);
  const cards = screen.getAllByRole("article");
  expect(screen.getAllByText("Gain manqué")).toHaveLength(2);
  expect(within(cards[0]!).getByText("Gain manqué").parentElement).toHaveTextContent("2,01 EUR");
  expect(within(cards[0]!).getByText("Retour").parentElement).toHaveTextContent("0,00 EUR");
  expect(screen.getByText("Gains manqués").parentElement).toHaveTextContent("4,02 EUR");
  expect(screen.getByText("Retour total").parentElement).toHaveTextContent("3,01 EUR");
  expect(screen.getByText("Bilan virtuel").parentElement).toHaveTextContent("-0,99 EUR");
});
