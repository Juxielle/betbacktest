import type { Report } from "./ensemble";

let pending: Promise<Report> | undefined;

export function loadReport(): Promise<Report> {
  pending ??= fetch("/model-report.json", { cache: "no-cache" }).then(async response => {
    if (!response.ok) throw Error("Rapport indisponible.");
    const report: Report = await response.json();
    if (!report.seasons?.length || !report.stakeCents) throw Error("Rapport incomplet.");
    return report;
  }).catch(error => {
    pending = undefined;
    throw error;
  });
  return pending;
}
