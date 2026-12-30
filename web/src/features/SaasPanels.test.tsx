import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ComparatorPanel } from "./comparator/ComparatorPanel";
import { ChallengesPanel } from "./challenges/ChallengesPanel";
import { SubscriptionPanel } from "./subscription/SubscriptionPanel";
import { httpClient } from "@/shared/api/httpClient";

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("SaaS Web Feature Panels", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks comparator cleanly for non-Pro users with upgrade notice", () => {
    wrap(<ComparatorPanel strategies={[]} enabled={false} />);
    expect(screen.getByText(/Offre Pro \/ Premium/i)).toBeInTheDocument();
  });

  it("renders challenges and gamification profile from API", async () => {
    vi.spyOn(httpClient, "get").mockImplementation(async (url: string) => {
      if (url === "/challenges") {
        return {
          data: {
            data: [
              {
                uuid: "c-1",
                slug: "weekly",
                title: "Challenge Hebdo Test",
                description: "100% virtuel",
                period_type: "weekly",
                initial_capital: "1000.00",
                currency: "EUR",
                min_decided_bets: 5,
                participants_count: 12,
                joined: false,
                non_monetary_notice: "Zéro argent réel",
              },
            ],
          },
        };
      }
      return {
        data: {
          data: {
            xp: 120,
            level: 2,
            next_level_xp: 200,
            badges: [],
            learning_objectives: [],
          },
        },
      };
    });

    wrap(<ChallengesPanel />);
    expect(await screen.findByText("Challenge Hebdo Test")).toBeInTheDocument();
    expect(await screen.findByText(/Niveau 2/i)).toBeInTheDocument();
  });

  it("renders configurable subscription plans and notifications center", async () => {
    vi.spyOn(httpClient, "get").mockImplementation(async (url: string) => {
      if (url === "/plans") {
        return {
          data: {
            data: [
              {
                uuid: "p-free",
                slug: "free",
                name: "Gratuit",
                description: "Découverte",
                price_monthly: "0.00",
                price_yearly: "0.00",
                currency: "EUR",
                features: { max_portfolios: 1, backtesting_enabled: false, strategy_comparison_enabled: false },
              },
              {
                uuid: "p-pro",
                slug: "pro",
                name: "Pro",
                description: "Backtesting complet",
                price_monthly: "9.99",
                price_yearly: "99.90",
                currency: "EUR",
                features: { max_portfolios: 10, backtesting_enabled: true, strategy_comparison_enabled: true },
              },
            ],
          },
        };
      }
      if (url === "/subscription") {
        return { data: { data: { subscription: null, effective_plan: { slug: "free" } } } };
      }
      if (url === "/invoices") {
        return { data: { data: [] } };
      }
      return { data: { data: { unread_count: 1, items: [{ id: "n-1", data: { title: "Bienvenue", body: "Capital fictif prêt" }, read_at: null, created_at: "2026-12-30T00:00:00Z" }] } } };
    });

    wrap(<SubscriptionPanel />);
    expect(await screen.findByText("Pro")).toBeInTheDocument();
    expect(await screen.findByText(/9\.99 EUR/i)).toBeInTheDocument();
    expect(await screen.findByText("Bienvenue")).toBeInTheDocument();
  });
});
