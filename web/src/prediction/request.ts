import type { AutomaticGoal } from "./options";

type Price = { uuid: string; odds: string };
export interface Game {
  id: string;
  home: string;
  away: string;
  date: string;
  prices: Record<string, Price>;
}
export type Pool = {
  history: (Game & { score: [number, number] })[];
  matches: Game[];
};
export type EngineRequest = Pool & { model: string; size: number; count: number; stake: number; risk?: number };
export type ModelTestRequest = Pool & {
  model: string;
  goal: AutomaticGoal;
  risk: number;
  count?: number;
  size?: number;
  stake: number;
  rows?: { size?: number; stake: number }[];
};
export type EngineReply = { tickets: string[][] } | { plan: AutomaticPlan } | { error: string };
export type AutomaticRequest = { matches: Game[]; budget: number; goal?: AutomaticGoal };
export type AutomaticPlan = { model: string; tickets: string[][]; stakes: string[] };
