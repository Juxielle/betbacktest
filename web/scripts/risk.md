# Objectifs prudents

Les deux onglets de tests utilisent par défaut Auto intelligent. Les quatre autres objectifs prudents appliquent les mêmes contrôles d’admissibilité avec des critères de classement différents. Les objectifs classiques, les tickets manuels et la grille de 35 configurations restent disponibles séparément.

## Construction des données

Depuis web, `npm run risk:profile` crée les profils par saison dans `public/risk-history.json`. La commande nécessite le rapport de référence et les prédictions mises en cache par `npm run backtest:models`. Les lignes corrélées d’un même match et d’une même tranche de cotes sont moyennées. Les estimations BETLAB sont exclues.

La date limite précède le premier match sélectionné. Seules les saisons terminées depuis plus d’un jour contribuent au profil. Chaque match de la compétition sélectionnée pèse 1, les autres 0,35. La sélection des experts combine le rapport de référence et, à partir de cinq saisons antérieures disponibles, la configuration de grille la plus proche des dimensions renseignées. La référence de grille utilisée pour les dimensions libres est 2 × 2. Les poids tiennent aussi compte des marchés et des tranches de cotes disponibles. Lors du test automatique, les recommandations des experts servent à départager les paris. Leur accord ne rend pas un pari admissible à lui seul.

## Limites de la simulation

Le filtre exige au moins 50 observations pondérées, une probabilité modélisée de gain d’au moins 45 % par sélection et un retour espéré supérieur à la mise avant et après ajustement. Le retour ajusté pondère à 60 % le retour théorique plafonné à 1,15 et à 40 % le retour empirique, puis retranche une erreur estimée sur la moyenne. Ces paramètres sont heuristiques. Ils ne constituent ni un intervalle de confiance ni une preuve de rentabilité.

Les scénarios simulent les scores à partir des probabilités du marché ou du modèle. Les rencontres distinctes sont supposées indépendantes. Un match ne peut apparaître qu’une fois dans le lot prudent. Les plafonds de probabilité simulée de perte du lot sont de 25 % pour Sécurité maximale, 35 % pour Protection du capital, 40 % pour Régularité, 50 % pour Auto intelligent et 60 % pour Rentabilité durable. Le risque observé peut dépasser ces seuils. La recherche compare un ensemble limité de lots et ne garantit pas un optimum global.

Le budget automatique est un maximum. La confiance réduit la mise avec un coefficient supplémentaire de 0,5 pour Protection du capital. Les mises manuelles sont conservées ou le lot est refusé. Les limites de session sont locales à l’écran des tests, sans conservation après fermeture. Elles ne constituent pas une limite bancaire.

## Reproduction du rapport

`npm run backtest:risk` produit `public/risk-test.json` à partir des mêmes archives et de la grille 2 × 2. Il ne relance pas le calcul de la grille. Les cinq objectifs automatiques sont rejoués depuis janvier 2025 avec les votes de référence archivés, une enveloppe de 10 unités par groupe et un capital initial de 1 000. Les résultats sont comptabilisés à la date de fin de chaque groupe. Les périodes peuvent se chevaucher. Le recul maximal est calculé sur le capital après règlement de chaque lot. Le test de résistance simule 2 000 trajectoires de 500 groupes par blocs de cinq, abstentions comprises.

Ces archives ont déjà servi à étudier les modèles. Une validation prospective sur de nouvelles données est nécessaire avant toute conclusion sur les performances futures.
