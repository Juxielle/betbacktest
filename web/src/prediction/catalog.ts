import {
  adaptiveModes, algorithms, builderModes, dynamicModels, gapModes, lastMileModes,
  marketObjectives, methods, objectives, profiles, selectionModes, v11Modes,
} from "./options";
import { predictionLabels } from "./hybridForecast";
import { predictionModes, type PredictionMode } from "./types";

function group(title: string, family: string, labels: readonly string[], start = 0) {
  return {
    title,
    entries: labels.slice(start).map((label, i) => ({ id: family + "-" + (start + i), label })),
  };
}

export const modelGroups = [
  { title: "Ensemble", entries: [{ id: "meta", label: "Méta-modèle intelligent" }] },
  { title: "Prédiction tous marchés", entries: predictionModes.map(id => ({ id, label: predictionLabels[id] })) },
  group("Modèles dynamiques", "dynamic", dynamicModels),
  group("V15 · Portefeuille automatique", "v15", objectives),
  group("Méthodes de génération", "method", methods, 1),
  group("V6 · Multi-marchés", "market", marketObjectives),
  group("Adaptatif", "adaptive", adaptiveModes),
  group("Expérimental · V7 à V9", "experimental", [
    "V7 · Expected Hits", "V7 · P(90 % +)", "V7 · MAX HIT 10", "V7 · Portefeuille équilibré",
    "V7.1 · Couverture du portefeuille", "V8 · Exact-Hit", "V7 · Recherche", "V8 · Recherche",
    "V8.1 · Matchs critiques", "V9 · Conservative", "V9 · Diversification contrôlée",
  ]),
  group("V11 · Optimisation adaptative", "v11", v11Modes),
  group("V12 · Construction progressive", "v12", builderModes),
  group("V12.1 · Last Mile", "last", lastMileModes, 1),
  group("V13 · Sélection des matchs", "v13", selectionModes, 1),
  group("V14 · Variantes", "gap", [
    "V14-A", "V14-B", "V14-C", "V14-D", "V14-E", "V14-F", "V14-G", "V14-H",
    ...gapModes, "Baseline Top1", "Baseline Random",
  ]),
  group("Algorithmes de recherche", "algorithm", algorithms),
  group("Profils de notation", "profile", profiles, 1),
];

export function modelLabel(id: string) {
  for (const { title, entries } of modelGroups) {
    const model = entries.find(item => item.id === id);
    if (model) return id.includes("-") && !id.startsWith("dynamic-")
      ? title.split(" · ")[0] + " · " + model.label : model.label;
  }
  return id;
}

export function isForecast(id: string): id is PredictionMode {
  return predictionModes.some(mode => mode === id);
}

export function needsHistory(id: string) {
  return id === "meta" || (isForecast(id) && id !== "market") || id.startsWith("v11-") || id === "v13-6" || id === "gap-6";
}
