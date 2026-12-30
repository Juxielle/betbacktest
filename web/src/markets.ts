export const markets = [
  { title: "Résultat du match", codes: ["1", "X", "2"] },
  { title: "Score exact", codes: ["SCORE_1_1"] },
  { title: "Double chance", codes: ["1X", "12", "X2"] },
  { title: "Remboursé si nul", codes: ["DNB_HOME", "DNB_AWAY"] },
  { title: "Les deux équipes marquent", codes: ["BTTS", "NO_BTTS"] },
  {
    title: "Total de buts",
    codes: Array.from({ length: 21 }, (_, i) => (i + 2) / 4).flatMap((value) => {
      const line = Number.isInteger(value) ? value.toFixed(1) : String(value);
      return ["OVER_" + line, "UNDER_" + line];
    }),
  },
];

const labels: Record<string, string> = {
  "1": "1 · Domicile",
  X: "X · Nul",
  "2": "2 · Extérieur",
  "1X": "1X",
  "12": "12",
  X2: "X2",
  BTTS: "Oui",
  NO_BTTS: "Non",
};
export function selectionLabel(code: string, standalone = false) {
  const score = /^SCORE_(\d+)_(\d+)$/.exec(code);
  if (score) return "Score exact · " + score[1] + "–" + score[2];
  if (code === "DNB_HOME" || code === "DNB_AWAY")
    return (standalone ? "Remboursé si nul · " : "") +
      (code === "DNB_HOME" ? "Domicile" : "Extérieur");
  const handicap = /^AH_(HOME|AWAY)_(-?\d+)$/.exec(code);
  if (handicap) {
    const line = Number(handicap[2]) / 4;
    return (
      (standalone ? "Handicap asiatique · " : "") +
      (handicap[1] === "HOME" ? "Domicile " : "Extérieur ") +
      (line > 0 ? "+" : "") +
      oddsText(line)
    );
  }
  const goals = /^(OVER|UNDER)_(\d+\.\d+)$/.exec(code);
  if (goals)
    return (
      (goals[1] === "OVER" ? "Plus de " : "Moins de ") +
      goals[2]!.replace(".", ",") +
      (standalone ? " buts" : "")
    );
  if (standalone && code.endsWith("BTTS"))
    return "Les deux équipes marquent · " + labels[code];
  return labels[code] ?? code;
}

export function oddsText(value: string | number) {
  return String(value)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "")
    .replace(".", ",");
}
