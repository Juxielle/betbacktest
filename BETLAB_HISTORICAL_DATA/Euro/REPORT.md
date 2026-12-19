# Championnat d’Europe masculin de l’UEFA · 2010 à 2026

Les quatre phases finales sont vérifiées au 17 décembre 2026. L’édition 2020 a eu lieu en 2021. Aucune phase finale en 2010 ou 2026. Les éliminatoires sont exclus.

| Euro | Matchs | Résultats | Avec 1N2 | Cotes | Paires statistiques | Prix sans heure de publication |
|---|---:|---:|---:|---:|---:|---:|
| 2012 | 31 | 31 | 31 | 1 271 | 248 | 1 271 |
| 2016 | 51 | 51 | 51 | 1 999 | 408 | 1 999 |
| 2020 | 51 | 51 | 51 | 3 831 | 408 | 3 831 |
| 2024 | 51 | 51 | 51 | 3 943 | 408 | 3 943 |
| Total | 184 | 184 | 184 | 11 044 | 1 472 | 11 044 |

Les 184 matchs disposent des trois issues 1N2 chez un même opérateur. Les huit indicateurs couvrent les tirs, les tirs cadrés, les corners, les cartons jaunes et rouges, la possession, les fautes et les hors-jeu. Aucun score ne manque. Les valeurs calculées en 2012 sont documentées ci-dessous.

Les archives contiennent 85 CSV importés et vérifiés sous MySQL 8.0.46, avec un dossier et une base de transit par édition. Le fichier matches.csv contient le score réglementaire, le score cumulé après prolongation et les tirs au but séparés. Les fichiers de cotes sont destinés à l’analyse historique. L’heure de publication des prix est inconnue. Le champ collected_at correspond au téléchargement. Écarter ces cotes des simulations qui exigent une heure de disponibilité vérifiée.

Les marchés de score exact, de handicap et de mi-temps restent à compléter. Les cotes des deux équipes marquant manquent en 2012 et le pari remboursé en cas de nul manque sur 11 rencontres de 2016. Les lacunes par ligne de buts sont détaillées par édition dans missing_data.csv. Les séries anonymes et les agrégats sont exclus du nombre de prix individuels.

Pour reprendre, vérifier SHA256SUMS, puis compléter les entrées par match_id et odds_id. L’Euro 2024 est la dernière édition de cette période. Aucune édition en attente.

## Sources et conditions d’utilisation de l’Euro

- [UEFA](https://www.uefa.com/uefaeuro/history/), fiches officielles, horaires, scores et statistiques. Chaque match renvoie à sa fiche et aux données JSON de match.uefa.com et matchstats.uefa.com. Les statistiques portent sur le match entier, prolongation comprise le cas échéant.
- Contributeurs de Wikipédia en anglais, feuilles de match des groupes et tours éliminatoires, adaptation sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Les minutes des buts servent au calcul des scores à la pause. Un but en temps additionnel est rattaché à sa période. Le référentiel de contrôle est [International football results de Mart Jürisoo](https://github.com/martj42/international_results), CC0.
- Pour 2012, les tirs totaux sont tirés du [jeu de données de kaito510](https://www.kaggle.com/datasets/kaito510/uefa-euro-stats-possession-shots-on-goal-etc), licence à confirmer. Les fiches UEFA de cette édition omettent des compteurs nuls. Pour 82 valeurs individuelles absentes, le total des événements recensés chez les joueurs est utilisé. L’absence d’événement est interprétée comme zéro. Ces valeurs sont identifiées dans player_totals.csv et peuvent être exclues. Les statistiques d’équipe originales restent disponibles dans statistics_uefa.csv.
- [TipsterArea](https://tipsterarea.com/), tableaux historiques par bookmaker. Les moyennes affichées sur les pages journalières sont isolées dans odds_aggregates.csv sous displayed, méthode de calcul à confirmer. [Kaunitz, Zhong et Kreiner, Beat the Bookie](https://www.kaggle.com/datasets/austro/beat-the-bookie-worldwide-football-dataset), extraits adaptés sous CC BY-SA 4.0. En 2012, les maxima de clôture par issue peuvent combiner plusieurs bookmakers. En 2016, les 84 329 observations anonymisées sont séparées. Les indices de 0 à 71 sont conservés sans les convertir en heures. Les identités et la disponibilité simultanée ne sont pas garanties.
- Les URL, dates de collecte UTC et empreintes des sources figurent dans source_manifest.csv. Les attributions s’appliquent aux extraits correspondants. Vérifier auprès des fournisseurs les droits de réutilisation et de redistribution commerciale avant exploitation dans BETLAB.
