# Auto intelligent V2

La V1 reste le choix par défaut. Dans Tests Automatiques, sélectionner « Auto intelligent V2 · expérimental ». Dans Tests Modèles, sélectionner d’abord « Méta-modèle intelligent ». Les montants et dimensions saisis sont respectés. Si ces contraintes empêchent de constituer un lot admissible, aucune mise n’est soumise. Les statistiques de session de la V2 sont distinctes.

## Données et chronologie

Depuis web, lancer `npm run backtest:v2` après avoir construit les données de référence et les profils décrits dans risk.md. Cette commande utilise le cache de référence, le rapport des modèles, les profils historiques et la grille 2 × 2 existante. Elle ne reprend pas le calcul de la grille. Lors d’un import d’archives, actualiser d’abord les données de référence et les profils. Les tests interactifs ne modifient pas l’historique.

Le rapport couvre les groupes démarrant depuis le 1er janvier 2025. Les archives disponibles au 30 décembre 2026 ont déjà été analysées. La période prospective accepte uniquement les groupes démarrant après cette date, après actualisation des données et nouvelle exécution. Aucun résultat n’est imputé aux groupes absents.

Pour chaque prédiction, la V2 utilise uniquement des groupes terminés plus d’un jour avant le premier match. Elle pondère les écarts entre probabilités et résultats par compétition, marché, sens du handicap, tranche de cotes et ancienneté. Le poids décroît de moitié en trois ans. Les lignes similaires d’une même rencontre sont moyennées. Le recalibrage conserve les remboursements et demi-règlements. Les erreurs passées des lots V2 sont enregistrées à partir de 2022, y compris pour les groupes gagnants, puis pondérées selon la concentration de la mise, le nombre de tickets, leur longueur et la compétition. Les groupes en cours sont exclus.

## Comparaison des lots

La V2 utilise les votes des experts de la V1, repondérés par le contexte historique. Les votes de référence archivés sont réutilisés lors du backtest. Le moteur compare des paris simples, des combinaisons et plusieurs répartitions en centimes. Il interdit la répétition d’une rencontre dans le lot. La recherche automatique explore des longueurs de 1 à 4, avec des lots mixtes. Le nombre de tickets est limité à 20 en automatique. Les longueurs imposées dans Tests Modèles peuvent atteindre 20 matchs.

Le moteur effectue un premier tri sur 512 scénarios puis compare au plus douze finalistes sur 8 192 scénarios partagés. La probabilité estimée de bénéfice doit atteindre 55 % et celle de perte intégrale rester au plus à 5 %. Les seuils sont expérimentaux. Les scores distincts sont simulés indépendamment entre rencontres et peuvent sous-estimer les pertes corrélées.

## Lecture des résultats

Dans Modèles, le comparatif V1 et V2 présente le rendement par unité misée, le recul maximal depuis le sommet du capital, les déficits et les pertes intégrales. Les groupes communs isolent les deux versions lorsqu’elles ont toutes deux misé. Le budget est plafonné à 10 unités par groupe et le capital initial de chaque période est de 1 000 unités. Les groupes sont comptabilisés à leur date de fin. Des périodes de jeu peuvent se chevaucher.

Le fichier public auto-v2.csv donne le détail par groupe. Dans auto-v2.json, markets dénombre les sélections partiellement ou totalement perdantes dans les lots déficitaires. Ces nombres dépendent du volume joué sur chaque marché et ne permettent pas d’attribuer à eux seuls la cause d’une perte. Les probabilités affichées sont des estimations. Le rendement historique ne garantit aucun gain futur.
