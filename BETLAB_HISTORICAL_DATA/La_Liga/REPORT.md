# BETLAB · La Liga 2010-2011 à 2025-2026

Le 17 décembre 2026, les 16 saisons de première division espagnole totalisent 6 080 rencontres, 35 clubs et 608 journées. Les 6 080 résultats sont disponibles et chaque rencontre dispose d’au moins un jeu 1N2 complet avant clôture. Les jointures entre matchs, journées, clubs et cotes ont été vérifiées sous MySQL 8.0.46. Les 304 CSV restent séparés par saison.

| Saison | Matchs | Résultats | Avec 1N2 | Matchs absents | Prix | Prix absents ou exclus | Mi-temps à part | Heures absentes | Clôture |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2010-2011 | 380 | 380 | 380 | 0 | 11391 | 9 | 380 | 0 | 0 |
| 2011-2012 | 380 | 380 | 380 | 0 | 11400 | 0 | 380 | 0 | 0 |
| 2012-2013 | 380 | 380 | 380 | 0 | 12522 | 18 | 25 | 2 | 1140 |
| 2013-2014 | 380 | 380 | 380 | 0 | 10254 | 6 | 32 | 0 | 1140 |
| 2014-2015 | 380 | 380 | 380 | 0 | 9195 | 1065 | 30 | 1 | 1140 |
| 2015-2016 | 380 | 380 | 380 | 0 | 9117 | 3 | 25 | 5 | 1140 |
| 2016-2017 | 380 | 380 | 380 | 0 | 9108 | 12 | 27 | 1 | 1140 |
| 2017-2018 | 380 | 380 | 380 | 0 | 9114 | 6 | 28 | 0 | 1137 |
| 2018-2019 | 380 | 380 | 380 | 0 | 7980 | 0 | 28 | 1 | 1140 |
| 2019-2020 | 380 | 380 | 380 | 0 | 19726 | 34 | 33 | 0 | 9880 |
| 2020-2021 | 380 | 380 | 380 | 0 | 19756 | 4 | 30 | 0 | 9878 |
| 2021-2022 | 380 | 380 | 380 | 0 | 19740 | 20 | 43 | 1 | 9869 |
| 2022-2023 | 380 | 380 | 380 | 0 | 19760 | 0 | 26 | 2 | 9880 |
| 2023-2024 | 380 | 380 | 380 | 0 | 18555 | 1205 | 31 | 0 | 9277 |
| 2024-2025 | 380 | 380 | 380 | 0 | 23514 | 1566 | 21 | 0 | 11777 |
| 2025-2026 | 380 | 380 | 380 | 0 | 25339 | 4301 | 15 | 0 | 12655 |
| Total | 6 080 | 6 080 | 6 080 | 0 | 236 471 | 8 249 | 1 154 | 13 | 81 193 |

## Utilisation dans BETLAB

Les 236 471 prix individuels comprennent 155 278 prix avant clôture et 81 193 prix de clôture. Les moyennes et maxima sont à part. Parmi les colonnes de prix présentes dans les sources, 8 239 cellules sont vides et 10 prix sont exclus (deux zéros et huit handicaps sans ligne). La couverture des marchés varie selon la saison. Les cotes individuelles de total 2,5 et de handicap asiatique apparaissent en 2019-2020. Aucun horaire de publication individuel n’est disponible. Les 2 639 prix Pinnacle 2025-2026 sont à écarter pour les tests sensibles à la fraîcheur.

Les 36 480 lignes statistiques comprennent chacune les valeurs des deux équipes. La possession et les hors-jeu ne sont pas fournis. Les 1 154 mi-temps absentes du socle sont dans football_data_details.csv. Les 13 horaires incertains sont laissés vides. Consulter les rapports de saison avant intégration, notamment pour la rencontre interrompue Granada–Mallorca en 2011. Les noms de stade sont ceux publiés. Les colonnes de provenance relient les valeurs à leurs sources.

## Sources

- [OpenFootball](https://github.com/openfootball/football.json) pour 2012-2013 à 2025-2026, données déclarées CC0.
- Wikipédia en espagnol, contributeurs de chaque édition de Primera División de España. Les rapports saisonniers citent chaque révision. Les tableaux adaptés et normalisés de cette source sont sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Football-Data, Espagne](https://football-data.co.uk/spainm.php) pour les contrôles, cotes et statistiques. [Conditions du fournisseur](https://football-data.co.uk/data.php) limitant les usages à la prédiction de matchs de championnat. Droits commerciaux et redistribution à clarifier avant toute publication. Les licences des autres sources ne couvrent pas ces données.
