# Serie A italienne · 2024-2025

Vérification du 17 décembre 2026. Les 20 clubs figurent chacun une fois dans les 38 journées de saison régulière. Les 380 paires ordonnées domicile–extérieur sont uniques. Les dix scores finaux absents du JSON de la dernière journée ont été vérifiés dans les tableaux italiens et Football-Data. La mi-temps Fiorentina–Inter a été contrôlée à 0-0.

| Indicateur | Nombre |
|---|---:|
| Rencontres au registre et résultats officiels | 380 |
| Matchs disputés | 380 |
| Avec au moins un jeu 1N2 complet | 380 |
| Avec 1N2 complet hors clôture | 380 |
| Résultats manquants, doublons ou matchs sans prix | 0 |
| Matchs sans exception signalée pour le temps réglementaire | 379 |
| Mi-temps à lire dans le complément | 38 |
| Horaires UTC non renseignés | 0 |
| Prix individuels | 23644 |
| Dont clôture | 11844 |
| 1N2 | 14538 |
| Total 2,5 buts | 4548 |
| Handicap asiatique | 4558 |
| BTTS et score exact | 0 |
| Cellules de prix absentes ou écartées dans les colonnes proposées | 1436 |
| Paires statistiques domicile et extérieur | 2280 |
| Paires manquantes parmi les six catégories de saison régulière | 0 |

## Lecture des résultats

Les 20 CSV ont été importés dans MySQL 8.0.46 via LOAD DATA INFILE. Les effectifs et jointures sont consignés dans mysql_check.txt. Exécuter le script LOCAL depuis le dossier de saison dans une base de transit vide. L’en-tête seul désigne une liste vide. Une cellule vide est une valeur inconnue ou sans objet.

Pour le classement, utiliser official_score et official_result dans outcomes.csv. Pour le score sur le terrain, utiliser matches.csv. Les mi-temps complémentaires de football_data_details.csv sont signalées par missing_in_openfootball. Les champs raw reproduisent les valeurs du fournisseur. standard_90min = 1 écarte les décisions administratives et les matchs repris un autre jour. Vérifier le règlement du bookmaker. Pour une reprise, match_date désigne le premier jour et completion_date le dernier.

Reprises signalées — ITA_A_2024_FIORENTINA__INTER_MILAN · fin le 2025-02-06.

Rencontres avec 1N2 complet uniquement à la clôture — aucune.

## Qualité et droits

Les heures de Rome et de Londres sont converties en UTC. Les divergences sont dans time_conflicts.csv. Une heure incertaine reste vide. Les sources de contrôle sont dans match_sources.csv et discrepancies.csv. Les champs json_index commencent à 0 et les lignes CSV à 1, en-tête inclus. Les stades, la possession et les hors-jeu ne sont pas documentés en saison régulière. Les identifiants natifs ne sont pas fournis. Les champs absents sont recensés dans missing_data.csv et missing_odds.csv, avec des catégories qui se recoupent.

Les sélections 1, X et 2 désignent domicile, nul et extérieur. La ligne de handicap est exprimée du point de vue du domicile. Les 5320 lignes agrégées sont distinctes des prix individuels. Écarter les agrégats incomplets ou incohérents suivants (0).

Aucun.

- [Contributeurs de Wikipédia en italien, Serie A 2024-2025](https://it.wikipedia.org/w/index.php?oldid=153852206). Journées et résultats réorganisés et normalisés sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Historique des auteurs sur la page.
- [OpenFootball](https://github.com/openfootball/football.json), données déclarées CC0.
- [Football-Data](https://football-data.co.uk/italym.php) fournit les prix, statistiques et compléments. [Conditions](https://football-data.co.uk/data.php) limitant l’usage à la prédiction des matchs de championnat. Obtenir les droits avant toute redistribution ou intégration commerciale. collected_at indique le téléchargement ou la collecte en UTC. Les cotes de Football-Data ne sont pas horodatées individuellement. Aucune valeur estimée.
