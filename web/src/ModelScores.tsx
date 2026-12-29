import { useState, type ReactNode } from "react";
import { ModelScores, type Scores } from "./useModelScores";

export function ModelScoresProvider({ children }: { children: ReactNode }) {
  const [scores, setScores] = useState<Scores>({});
  function add(model: string, result: Scores[string]) {
    setScores(previous => {
      const old = previous[model];
      return {
        ...previous,
        [model]: {
          count: (old?.count ?? 0) + result.count,
          won: (old?.won ?? 0) + result.won,
          correct: (old?.correct ?? 0) + result.correct,
          picks: (old?.picks ?? 0) + result.picks,
          staked: (old?.staked ?? 0) + result.staked,
          returned: (old?.returned ?? 0) + result.returned,
        },
      };
    });
  }
  return (
    <ModelScores.Provider value={{ scores, add }}>
      {children}
    </ModelScores.Provider>
  );
}
