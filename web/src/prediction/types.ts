export const singles = ["1", "X", "2"] as const;
export type Single = typeof singles[number];
export const predictionModes = ["market", "form", "hybrid", "auto"] as const;
export type PredictionMode = typeof predictionModes[number];
type Probabilities = Record<Single, number>;
export interface MatchForecast {
  mode: PredictionMode;
  day: string;
  cutoff: string;
  market: Probabilities;
  probability: Probabilities;
  reliability: number;
  weight: number;
  reason: string;
}
export interface Match {
  id: string;
  date: string;
  home: string;
  away: string;
  sport: string;
  country: string;
  odds: Probabilities;
  forecast?: MatchForecast;
}
export interface HistoricalMatch {
  match: Match;
  result: Single;
  status?: "final";
  finalAt: string;
  observedAt?: string;
  goals: { home: number; away: number };
}

// Normalized inverse odds from bet-tickets/src/calculations.ts.
export function marketProbability({ odds }: Match): Probabilities {
  const sum = singles.reduce((total, key) => total + 1 / odds[key], 0);
  return { "1": 1 / odds["1"] / sum, X: 1 / odds.X / sum, "2": 1 / odds["2"] / sum };
}
