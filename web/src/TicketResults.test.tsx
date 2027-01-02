import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { SimulationResults, TicketCard } from "./TicketResults";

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

it("shows the potential return including stake for a pending ticket", () => {
  render(<TicketCard currency="EUR" ticket={{
    stake: "1.00", currency: "EUR", total_odds: "2.0050", selections: "[]",
    portfolio_name: "Test", status: "validated", payout: null,
  }} />);
  expect(screen.getByText("Gain potentiel").parentElement).toHaveTextContent("2,01 EUR");
  expect(screen.queryByText("Retour")).toBeNull();
});

it("distinguishes ticket creation from kickoffs for a simple and a combined ticket", () => {
  const ticket = {
    uuid: "ticket", portfolio_id: "wallet", created_at: "2027-01-02 11:35:08",
    stake: "10", currency: "EUR", total_odds: "2.00",
    portfolio_name: "Test", status: "validated", payout: null,
  };
  const leg = {match_id: "a", label: "A – B", kickoff_at: "2027-01-02 12:30:00", selection: "1", locked_odds: "2"};
  const card = (legs: typeof leg[]) => <TicketCard currency="EUR" ticket={{...ticket, selections: JSON.stringify(legs)}} />;
  const {rerender} = render(card([leg]));
  expect(screen.getByText(/Créé le/)).toBeVisible();
  expect(screen.getByText(/Coup d’envoi/)).toHaveAttribute("datetime", "2027-01-02T12:30:00Z");
  rerender(card([leg, {...leg, match_id:"b", kickoff_at:"2027-01-02 15:00:00"}]));
  expect(screen.getAllByText(/Coup d’envoi/)).toHaveLength(2);
});

it("shows the estimated result time only on pending tickets", () => {
  const ticket = {
    stake: "1.00", currency: "EUR", total_odds: "2.00", selections: "[]",
    portfolio_name: "Test", status: "validated", payout: null,
    estimated_result_at: "2027-01-02T19:15:00+00:00",
  };
  const {rerender} = render(<TicketCard ticket={ticket} currency="EUR" />);
  expect(screen.getByLabelText(/Résultat estimé/)).toHaveAttribute("datetime", ticket.estimated_result_at);
  rerender(<TicketCard ticket={{ ...ticket, status: "won" }} currency="EUR" />);
  expect(screen.queryByLabelText(/Résultat estimé/)).toBeNull();
  expect(screen.getByText("Résultats officiels")).toBeVisible();
});
