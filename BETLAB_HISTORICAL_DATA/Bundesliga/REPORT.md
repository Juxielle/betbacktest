# Bundesliga allemande · 2010-2011 à 2025-2026

Au 17 décembre 2026, les 16 saisons régulières sont vérifiées. Les 32 clubs ont disputé 4 896 rencontres. Les trois sources concordent sur les résultats officiels. Chaque match possède un triplet 1N2 complet avant clôture chez au moins un opérateur. Les 32 rencontres de barrage sont livrées à part et exclues des totaux.

| Saison | Matchs | Résultats | Avec 1N2 | Matchs absents | Cotes | Prix absents ou exclus | MT complétées | Heures absentes | Clôture | Paires statistiques | Ordinaires | Avec 1N2 avant clôture | Stades absents |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2010-2011 | 306 | 306 | 306 | 0 | 9180 | 0 | 14 | 2 | 0 | 1836 | 305 | 306 | 202 |
| 2011-2012 | 306 | 306 | 306 | 0 | 9180 | 0 | 22 | 6 | 0 | 1836 | 306 | 306 | 153 |
| 2012-2013 | 306 | 306 | 306 | 0 | 10098 | 0 | 20 | 2 | 918 | 1836 | 306 | 306 | 73 |
| 2013-2014 | 306 | 306 | 306 | 0 | 8256 | 6 | 13 | 0 | 918 | 1836 | 306 | 306 | 0 |
| 2014-2015 | 306 | 306 | 306 | 0 | 7413 | 849 | 28 | 2 | 918 | 1836 | 306 | 306 | 207 |
| 2015-2016 | 306 | 306 | 306 | 0 | 7344 | 0 | 24 | 4 | 918 | 1836 | 306 | 306 | 275 |
| 2016-2017 | 306 | 306 | 306 | 0 | 7341 | 3 | 19 | 1 | 918 | 1836 | 306 | 306 | 75 |
| 2017-2018 | 306 | 306 | 306 | 0 | 7341 | 3 | 21 | 3 | 918 | 1836 | 306 | 306 | 0 |
| 2018-2019 | 306 | 306 | 306 | 0 | 6420 | 6 | 17 | 0 | 915 | 1836 | 306 | 306 | 185 |
| 2019-2020 | 306 | 306 | 306 | 0 | 15885 | 27 | 12 | 0 | 7929 | 1836 | 306 | 306 | 232 |
| 2020-2021 | 306 | 306 | 306 | 0 | 15892 | 20 | 18 | 0 | 7946 | 1836 | 306 | 306 | 238 |
| 2021-2022 | 306 | 306 | 306 | 0 | 15891 | 21 | 16 | 0 | 7945 | 1836 | 305 | 306 | 305 |
| 2022-2023 | 306 | 306 | 306 | 0 | 15860 | 52 | 15 | 0 | 7932 | 1836 | 306 | 306 | 267 |
| 2023-2024 | 306 | 306 | 306 | 0 | 14826 | 1086 | 13 | 0 | 7414 | 1836 | 306 | 306 | 306 |
| 2024-2025 | 306 | 306 | 306 | 0 | 18969 | 1227 | 23 | 0 | 9509 | 1830 | 305 | 306 | 305 |
| 2025-2026 | 306 | 306 | 306 | 0 | 20324 | 3544 | 12 | 0 | 10125 | 1836 | 306 | 306 | 306 |
| Total | 4896 | 4896 | 4896 | 0 | 190220 | 6844 | 287 | 20 | 65223 | 29370 | 4893 | 4896 | 3129 |

## Utilisation des fichiers

- Les 352 CSV ont été importés et contrôlés dans MySQL 8.0.46. Chaque saison dispose d’un script import_mysql8.sql pour une base de transit vide. Les fichiers sont en UTF-8 avec séparateur virgule. Les champs vides représentent des valeurs inconnues ou sans objet.
- Joindre matches.csv, odds.csv et statistics.csv par match_id après avoir filtré le marché et l’indicateur souhaités. Les identifiants externes et les stades disponibles sont dans openligadb.csv. Les 20 divergences horaires non résolues sont conservées dans time_conflicts.csv avec les autres écarts. Toutes les mi-temps de la saison régulière sont renseignées.
- Prendre outcomes.csv pour les classements. Pour les simulations ordinaires, sélectionner standard_90min = 1. St. Pauli–Schalke en 2011 et Bochum–Mönchengladbach en 2022 ont été arrêtés à 0-2. Union Berlin–Bochum en décembre 2024 a fini à 1-1 sur le terrain et a été attribué 0-2. Les six indicateurs sont absents pour ce match. Les statistiques des deux matchs interrompus sont partielles.
- missing_odds.csv recense les cellules individuelles absentes ou exclues des colonnes disponibles. Les marchés couverts sont le 1N2, les totaux de 2,5 buts et le handicap asiatique selon disponibilité. Les dates de publication sont inconnues. Ne pas assimiler le relevé avant clôture à une ouverture. Les données Pinnacle de 2025-2026 peuvent être périmées. Consulter missing_data.csv pour les autres lacunes par unité.
- relegation_playoffs.csv comporte deux résultats par saison, sans prix, statistiques détaillées ni horaires. Les colonnes de prolongation et tirs au but sont séparées. Voir le [format officiel](https://www.bundesliga.com/en/bundesliga/news/how-does-promotion-and-relegation-work-in-the-bundesliga-10645).
- Pour reprendre, contrôler SHA256SUMS et comparer les identifiants existants avant tout ajout. Conserver une copie des valeurs sources et ne compléter que les champs vides après vérification.

## Sources Bundesliga

[Football-Data](https://football-data.co.uk/germanym.php) fournit les prix, statistiques et scores de contrôle. Ses [conditions](https://football-data.co.uk/data.php) limitent les usages à la prédiction des matchs de championnat. Obtenir l’autorisation avant redistribution ou exploitation commerciale. [OpenFootball](https://github.com/openfootball/football.json) est sous CC0. Les tableaux des barrages sont adaptés des contributeurs de Wikipédia en allemand sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), avec liens par saison. Les décisions de la DFB sont référencées dans outcomes.csv. Voir source_manifest.csv pour les URL et empreintes des fichiers sources.

Daten von OpenLigaDB (www.openligadb.de), lizenziert unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). L’extrait openligadb.csv et les données de contrôle correspondantes sont soumis à cette licence. Conserver l’attribution et respecter les obligations de partage à l’identique des bases dérivées.
