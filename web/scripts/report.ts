import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { modelGroups } from "../src/prediction/catalog";
import { combine, emptyStats, metaId, selectExperts, type Report, type Season } from "../src/prediction/ensemble";
import { factor, marketRule } from "../src/prediction/scoreMarkets";
import type { Game } from "../src/prediction/request";

type Batch = {
  start: string; end: string; matches: Game[]; scores: [number, number][];
  predictions: Record<string, string[]>; errors: Record<string, string>;
};

const cache = "node_modules/.cache/model-replay/";
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const competitions: {id:string; name:string}[] = read("public/history/competitions.json");
const report: Report = { stakeCents: 1000, size: 2, seasons: [] };
const ids = modelGroups.flatMap(group => group.entries.map(e => e.id));
const files = readdirSync("../backend/storage/app/private/training").filter(f => f.endsWith(".json"));
const sources = files.map(file => {
  const batches: Batch[] = read(cache + file);
  const [,competition,season] = /^(.+)_(\d{4}(?:-\d{4})?)\.json$/.exec(file)!;
  return { competition, season, batches, end: batches.at(-1)!.end };
}).sort((a,b) => a.end.localeCompare(b.end));
let failures = 0;

for (const { competition, season, batches, end } of sources) {
  const label = competitions.find(c => c.id === competition)?.name ?? competition;
  const summary: Season = {
    competition, label, season, start: batches[0].start, end,
    matches: batches.reduce((n, b) => n + b.matches.length, 0), batches: batches.length,
    results: Object.fromEntries(ids.map(id => [id, emptyStats()])),
  };
  for (const { matches, scores, predictions, errors, start } of batches) {
    const experts = selectExperts(report, start, [label]);
    const ballots = experts.filter(e => predictions[e.id]).map(e => ({ ...e, tickets: [predictions[e.id]] }));
    if (ballots.length >= 2) predictions[metaId] = combine(matches, ballots, 1, report.size)[0];
    const quotes = new Map(matches.flatMap((m, i) =>
      Object.entries(m.prices).map(([code, q]) => [q.uuid, { code, odds: +q.odds, i }] as const)));
    for (const id of ids) {
      const row = summary.results[id];
      const ticket = predictions[id];
      if (!ticket) {
        if (failures++ < 10) console.warn(competition, season, start, id, errors[id]);
        continue;
      }
      if (ticket.length !== report.size || new Set(ticket.map(uid => quotes.get(uid)!.i)).size !== report.size)
        throw Error("Invalid ticket: " + id);
      row.tickets++;
      let settled = 1;
      for (const uid of ticket) {
        const { code, odds, i } = quotes.get(uid)!;
        const margin = marketRule(code)!(...scores[i]);
        if (margin !== 0) row.decided++;
        if (margin > 0) row.hits++;
        settled *= factor(margin, odds);
      }
      const payout = Math.round(report.stakeCents * Math.round(settled * 10000 + 1e-7) / 10000);
      row.returned += payout;
      if (payout > report.stakeCents) row.won++;
      if (payout === report.stakeCents) row.refunded++;
    }
  }
  report.seasons.push(summary);
}
console.log(report.seasons.length, "archives,", ids.length, "models,", failures, "skipped");
writeFileSync("public/model-report.json", JSON.stringify(report));
