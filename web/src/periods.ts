export const periods = [
  "Aujourd’hui",
  "Hier",
  "7 derniers jours",
  "1 mois",
  "3 mois",
  "Tout",
];

export function range(period: string) {
  if (period === "Tout") return {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  const end = new Date(today);
  if (period !== "Hier") end.setDate(end.getDate() + 1);
  if (period === "Hier") start.setDate(start.getDate() - 1);
  if (period === "7 derniers jours") start.setDate(start.getDate() - 6);
  if (period === "1 mois" || period === "3 mois") {
    const day = start.getDate();
    start.setDate(1);
    start.setMonth(start.getMonth() - (period === "1 mois" ? 1 : 3));
    const last = new Date(
      start.getFullYear(),
      start.getMonth() + 1,
      0,
    ).getDate();
    start.setDate(Math.min(day, last));
  }
  const utc = (date: Date) => date.toISOString().slice(0, 19).replace("T", " ");
  return { from: utc(start), until: utc(end) };
}
