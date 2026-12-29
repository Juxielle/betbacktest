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
  auto: ["Auto", "Équilibre la probabilité de bénéfice et la diversité des tickets."],
  coverage: ["Couverture de tickets", "Diversifie les scénarios pour favoriser au moins un ticket gagnant."],
  gain: ["Maximisation du gain", "Privilégie les gains potentiels élevés en tenant compte des chances de réussite."],
  protect: ["Protection de la mise", "Mise davantage sur les tickets les plus probables, sans garantie de remboursement."],
  profit: ["Probabilité de bénéfice", "Favorise les scénarios où les gains cumulés dépassent la mise totale."],
} as const
export type AutomaticGoal = keyof typeof automaticGoals
export const gapModes=['Precision','Top2','DC','Hybrid'] as const
