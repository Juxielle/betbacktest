export const markets = [
  { title: "Résultat du match", codes: ["1", "X", "2"] },
  { title: "Double chance", codes: ["1X", "12", "X2"] },
  { title: "Les deux équipes marquent", codes: ["BTTS", "NO_BTTS"] },
  {
    title: "Total de buts",
    codes: [
      "OVER_0.5",
      "UNDER_0.5",
      "OVER_1.5",
      "UNDER_1.5",
      "OVER_2.5",
      "UNDER_2.5",
      "OVER_3.5",
      "UNDER_3.5",
      "OVER_4.5",
      "UNDER_4.5",
      "OVER_5.5",
      "UNDER_5.5",
    ],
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
