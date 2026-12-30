import type { Game } from "./request";
import type { Single } from "./types";

// Margin in quarter goals. ±1 settles half the stake, zero refunds it.
type Margin = (home: number, away: number) => number;
const binary = (yes: boolean) => yes ? 2 : -2;
const fixed = new Map<string, Margin>([
  ["1", (h, a) => binary(h > a)], ["X", (h, a) => binary(h === a)], ["2", (h, a) => binary(h < a)],
  ["1X", (h, a) => binary(h >= a)], ["X2", (h, a) => binary(h <= a)], ["12", (h, a) => binary(h !== a)],
  ["DNB_HOME", (h, a) => 4 * (h - a)], ["DNB_AWAY", (h, a) => 4 * (a - h)],
  ["BTTS", (h, a) => binary(h > 0 && a > 0)], ["NO_BTTS", (h, a) => binary(!h || !a)],
]);

export function marketRule(code: string): Margin | undefined {
  const handicap = /^AH_(HOME|AWAY)_(-?\d+)$/.exec(code);
  if (handicap) return (h, a) => 4 * (handicap[1] === "HOME" ? h - a : a - h) + Number(handicap[2]);
  const total = /^(OVER|UNDER)_(\d+\.(?:0|25|5|75))$/.exec(code);
  if (total) return (h, a) => 4 * (total[1] === "OVER" ? 1 : -1) * (h + a - Number(total[2]));
  const score = /^SCORE_(\d+)_(\d+)$/.exec(code);
  if (score) return (h, a) => binary(h === Number(score[1]) && a === Number(score[2]));
  return fixed.get(code);
}

export function factor(margin: number, odds: number) {
  return margin > 1 ? odds : margin === 1 ? (odds + 1) / 2 : margin === 0 ? 1 : margin === -1 ? .5 : 0;
}

// Reference probabilities for the result-based seed models only. Missing outcomes
// never get a quote identifier and cannot be submitted as selections.
export function resultOdds({ prices }: Game) {
  return { 1: Number(prices[1]?.odds ?? 3), X: Number(prices.X?.odds ?? 3), 2: Number(prices[2]?.odds ?? 3) };
}

function poisson(mean: number) {
  const mass = [Math.exp(-mean)];
  for (let i = 1; i <= 12; i++) mass.push(mass[i - 1]! * mean / i);
  return mass;
}

type Probabilities = Record<Single, number>;
export function scoreMarkets(game: Game, forecast?: Probabilities) {
  const prices = game.prices;
  const ref = resultOdds(game);
  const sum = 1 / ref[1] + 1 / ref.X + 1 / ref[2];
  const p = forecast ?? { 1: 1 / ref[1] / sum, X: 1 / ref.X / sum, 2: 1 / ref[2] / sum };
  const share = .5 + .35 * (p[1] - p[2]);
  const away = poisson(2.6 * (1 - share));
  const scores = poisson(2.6 * share).flatMap((ph, h) => away.map((pa, a) => ({
    h, a, mass: ph * pa, result: (h > a ? "1" : h < a ? "2" : "X") as Single,
  })));
  const offers = Object.entries(prices).flatMap(([code, price]) => {
    const rule = marketRule(code);
    if (!rule || !price || !(+price.odds > 1)) return [];
    const margins = scores.map(s => rule(s.h, s.a));
    return [{ code, uuid: price.uuid, odds: +price.odds, margins }];
  });

  // Fit the score distribution to complementary two-way prices, removing
  // the bookmaker margin. Only the settled fraction counts on Asian lines.
  const pairs = offers.flatMap(offer => {
    const code = offer.code;
    const other = code === "BTTS" ? "NO_BTTS" : code === "DNB_HOME" ? "DNB_AWAY"
      : code.startsWith("OVER_") ? code.replace("OVER_", "UNDER_")
      : code.startsWith("AH_HOME_") ? "AH_AWAY_" + -Number(code.slice(8)) : "";
    const opposite = prices[other];
    return opposite ? [{ ...offer, target: +opposite.odds / (+opposite.odds + offer.odds) }] : [];
  });
  for (let pass = 0; pass < 3; pass++) {
    for (const { margins, target } of pairs) {
      let win = 0, loss = 0;
      scores.forEach(({ mass }, i) => {
        const part = Math.min(1, Math.abs(margins[i]!) / 2);
        if (margins[i]! > 0) win += mass * part;
        else loss += mass * part;
      });
      if (!win || !loss) continue;
      scores.forEach((s, i) => {
        const margin = margins[i]!;
        const scale = margin > 0 ? target * (win + loss) / win : (1 - target) * (win + loss) / loss;
        s.mass *= 1 + Math.min(1, Math.abs(margin) / 2) * (scale - 1);
      });
    }
    const totals = { 1: 0, X: 0, 2: 0 };
    for (const s of scores) totals[s.result] += s.mass;
    if (prices[1] && prices.X && prices[2])
      for (const s of scores) s.mass *= p[s.result] / totals[s.result];
    else {
      const total = totals[1] + totals.X + totals[2];
      for (const s of scores) s.mass /= total;
    }
  }
  return offers.map(({ code, uuid, odds, margins }) => {
    let probability = 0, upside = 0, recovery = 0;
    const wins = { 1: 0, X: 0, 2: 0 };
    const factors = scores.map(({ mass, result }, i) => {
      const payout = factor(margins[i]!, odds);
      if (payout > 1) {
        wins[result] += mass;
        probability += mass;
        upside += mass * (payout - 1);
      }
      recovery += mass * Math.min(1, payout);
      return payout;
    });
    return { code, uuid, odds, probability, upside, recovery, wins, factors, scores, match: game.id };
  });
}
export type Offer = ReturnType<typeof scoreMarkets>[number];
