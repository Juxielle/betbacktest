// Original option lists from bet-tickets. Keep indices stable for saved tickets.
export const adaptiveModes=['Référence V2','Précision','Couverture','Équilibre','Max Hit'] as const
export const marketObjectives=['Précision','Max Hit','Robust','Couverture','Équilibre'] as const
export const profiles = ['Personnalisé','Prudent','Équilibré','Diversifié']
export const methods = ['', 'Favoris', 'Favoris protégés', 'Scénarios alternatifs', 'Branches', 'Matchs pivots', 'Répartition par confiance', 'Couverture 1X2', 'Couverture des doubles chances', 'Couverture des nuls', 'Scénarios globaux', 'Diversification par exposition', 'Minimisation des chevauchements', 'Diversification des scénarios', 'Couverture équilibrée', 'Portefeuille optimisé', 'Hybride', 'Aléatoire pondérée', 'Optimisation combinatoire', 'Optimisation par recherche locale', 'Optimisation par simulation Monte-Carlo']
export const algorithms=['Automatique','Glouton amélioré','Backtracking borné','Recherche locale','Recuit simulé','Beam Search','Beam Search hiérarchique','Recherche taboue','Grand voisinage','Beam Search adaptatif']
export const builderModes=['Construction directe','Progressive 4 → N','Progressive 5 → N','Progressive 8 → N',
  'Progressive + Pivot','Progressive + Global Optimizer'] as const
export const v11Modes=['Référence','Matchs pivots adaptatif','Optimiseur global'] as const
export const selectionModes=['Désactivé','Top-N','Pivot','Progressive','Set Optimizer','Hybrid','Auto'] as const
export const lastMileModes=['Désactivé','Last Mile · protéger et réallouer','Couverture · ordre portefeuille','V12.1 complet','Ordre · probabilité individuelle'] as const
export const dynamicModels=['Current','Pivot','Max Hit','Progressive','V12','V12.1','V13','V14','Recovery'] as const
export const objectives=['Équilibre','Précision','Couverture','Personnalisé'] as const
export const automaticGoals = {
  auto: ["Auto intelligent", "Adapte la sélection aux cotes et à l’historique. Peut recommander de ne pas miser."],
  v2: ["Auto intelligent V2 · expérimental", "Compare plusieurs répartitions de mise. Refuse les lots dont la perte totale estimée dépasse 5 %. Ce seuil ne garantit pas le résultat."],
  safety: ["Sécurité maximale", "Privilégie les tickets courts et limite la probabilité de perte simulée."],
  capital: ["Protection du capital", "Réduit l’exposition et privilégie la récupération de la mise."],
  positive: ["Rentabilité durable", "Exige une espérance positive après ajustement pour incertitude, sans garantie de gain."],
  steady: ["Régularité des résultats", "Privilégie les scénarios de faible volatilité."],
  coverage: ["Couverture de tickets", "Diversifie les scénarios pour favoriser au moins un ticket gagnant."],
  gain: ["Maximisation du gain", "Compare les gains et les pertes simulés selon les cotes et les scénarios communs aux tickets."],
  protect: ["Protection de la mise", "Mise davantage sur les tickets les plus probables, sans garantie de remboursement."],
  profit: ["Probabilité de bénéfice", "Favorise les scénarios où les gains cumulés dépassent la mise totale."],
} as const
export type AutomaticGoal = keyof typeof automaticGoals
export const gapModes=['Precision','Top2','DC','Hybrid'] as const
