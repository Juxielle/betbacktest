export const archiveSource = "Cotes du backtest · multi-sources";

export function archivePrices<T extends {selection:string; provider?:string; odds:string}>(prices:T[]):T[] {
  const rank = (s="") => s.endsWith(" · moyenne") ? 0 : s.includes("ouverture") ? 1 : s.includes("clôture") ? 3 : 2;
  const found = new Set<string>();
  return prices.filter(q => q.provider !== "Estimation BETLAB" && +q.odds > 1)
    .sort((a,b) => rank(a.provider) - rank(b.provider))
    .filter(q => !found.has(q.selection) && found.add(q.selection));
}
