import { createContext, useContext } from "react";

type Score = { count: number; won: number; staked: number; returned: number; picks: number; correct: number };
export type Scores = Record<string, Score>;
export function versionScores(scores: Scores,v2=false): Scores {
  if (!v2) return scores;
  const result={...scores};
  delete result.meta;
  if(scores["meta-v2"]) result.meta=scores["meta-v2"];
  return result;
}
type Session = {
  scores: Scores;
  add: (model: string, result: Score) => void;
};
export const ModelScores = createContext<Session | null>(null);

export function useModelScores() {
  const session = useContext(ModelScores);
  if (!session) throw Error("Session de tests indisponible.");
  return session;
}

function roi(score: Score) {
  return (score.returned - score.staked) / score.staked;
}

function accuracy(score: Score) {
  return score.correct / score.picks;
}

const percent = new Intl.NumberFormat("fr-FR", {
  style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero",
});
export function performanceText(score: Score) {
  return "ROI " + percent.format(roi(score)) + " · " + score.won + "/" + score.count + " tickets gagnés" +
    (score.picks ? " · " + Math.round(accuracy(score) * 100) + " % de paris justes" : "");
}
