# Bundesliga · 2023-2024

Collecte du 17 décembre 2026. Saison régulière vérifiée. Enrichissement partiel.

| Indicateur | Nombre |
|---|---:|
| Matchs attendus, collectés et avec résultat officiel | 306 |
| Matchs absents, sans résultat ou sans triplet 1N2 | 0 |
| Matchs avec cotes 1N2 complètes chez au moins un opérateur | 306 |
| Avec 1N2 hors clôture | 306 |
| Cotes individuelles valides | 14826 |
| Dont clôture | 7414 |
| Prix absents ou écartés | 1086 |
| Lignes agrégées | 4284 |
| Paires statistiques sur 1 836 | 1836 |
| Paires manquantes | 0 |
| Heures UTC non résolues | 0 |
| Stades non renseignés dans OpenLigaDB | 306 |
| Mi-temps complétées hors OpenFootball | 13 |
| Matchs ordinaires | 306 |

## Contrôles

18 clubs et 34 journées de 9 rencontres. Chaque paire domicile–extérieur est unique. Les 306 scores officiels concordent entre OpenFootball, Football-Data et OpenLigaDB. Import des 22 CSV dans MySQL 8.0.46 et vérification des jointures, voir mysql_check.txt. Clé commune match_id. Les chaînes vides sont à importer comme NULL.

Aucune décision disciplinaire identifiée sur les scores.

Utiliser outcomes.csv pour les résultats officiels et standard_90min = 1 pour isoler les matchs ordinaires. Les scores à 90 minutes restent vides en cas d’arrêt définitif. Les mi-temps viennent de Football-Data et sont comparées à OpenFootball quand disponibles. Voir match_sources.csv et discrepancies.csv. Les horaires Europe/Berlin sont convertis en UTC. En cas de divergence, priorité à l’accord entre Football-Data (Europe/Londres) et OpenLigaDB. Les conflits figurent dans time_conflicts.csv.

## Cotes et statistiques

9984 prix 1N2, 2394 prix sur le seuil de 2,5 buts, 2448 prix de handicap asiatique. pre_closing désigne le relevé avant clôture, sans garantie de première publication. Heure de téléchargement distincte de l’heure de publication inconnue. missing_odds.csv recense les prix vides, ≤ 1 ou sans ligne exploitable. Les moyennes et maxima restent séparés. 2 agrégats à contrôler.
- DEU_BL1_2023_DEU_WERDER_BREMEN__DEU_BAYERN_MUNICH · asian_handicap · home · pre_closing
- DEU_BL1_2023_DEU_WERDER_BREMEN__DEU_BAYERN_MUNICH · asian_handicap · away · pre_closing


Six indicateurs par équipe lorsque disponibles (tirs, tirs cadrés, corners, jaunes, rouges, fautes). missing_data.csv distingue les unités et les marchés non couverts. Aucun comblement par estimation.

## Barrages et sources

Deux rencontres supplémentaires avec résultats dans relegation_playoffs.csv, hors totaux et sans cotes, heures ou statistiques détaillées. regulation désigne le score à 90 minutes, aet après prolongation et pens la séance de tirs au but. Table adaptée des [contributeurs de Wikipédia en allemand](https://de.wikipedia.org/wiki/Fu%C3%9Fball-Bundesliga_2023/24#Relegation), sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Les URL et empreintes figurent dans source_manifest.csv. [OpenFootball](https://github.com/openfootball/football.json) sous CC0. [Football-Data](https://football-data.co.uk/data.php) réserve ses données à la prédiction de matchs de championnat. Vérifier les droits avant diffusion ou exploitation commerciale. openligadb.csv et les extraits de contrôle correspondants sont soumis à l’ODbL. Daten von OpenLigaDB (www.openligadb.de), lizenziert unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Conserver les mentions et respecter le partage à l’identique applicable aux bases dérivées.
