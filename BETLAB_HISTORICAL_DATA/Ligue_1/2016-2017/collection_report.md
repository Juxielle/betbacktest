# Ligue 1 · 2016-2017

Vérification du 17 décembre 2026. Saison régulière, hors barrages de promotion et relégation. 20 clubs, 38 journées au calendrier. Bastia–Lyon a été interrompu à 0-0 à la pause. Victoire attribuée à Lyon. Le 0-3 du fichier Football-Data est conservé uniquement comme valeur brute. Les six catégories statistiques manquent pour cette rencontre.

| Contrôle | Nombre |
|---|---:|
| Matchs effectivement disputés et collectés | 380 |
| Résultats officiels | 380 |
| Matchs avec au moins un 1N2 complet avant clôture | 380 |
| Matchs manquants, sans issue ou sans prix | 0 |
| Matchs sans exception administrative ou interruption définitive signalée | 379 |
| Mi-temps disponibles séparément | 29 |
| Heures UTC manquantes | 0 |
| Cotes individuelles retenues | 9111 |
| Avant clôture | 7971 |
| Clôture | 1140 |
| 1N2 | 9111 |
| Total 2,5 buts | 0 |
| Handicap asiatique | 0 |
| Cellules de prix absentes ou exclues | 9 |
| Statistiques par paire domicile et extérieur | 2274 |
| Paires manquantes sur les six catégories suivies | 6 |

## Utilisation dans BETLAB

Les 21 CSV ont été chargés dans MySQL 8.0.46 par LOAD DATA INFILE. Les jointures et effectifs figurent dans mysql_check.txt. Le script LOCAL s’exécute depuis le dossier de saison dans une base de transit vide. Les champs vides valent NULL. Les rapports sans ligne après l’en-tête indiquent une liste vide.

Consulter outcomes.csv pour le résultat officiel (home, draw ou away). score_on_field indique le score sur le terrain, y compris à l’interruption. matches.csv contient les scores à 90 minutes uniquement si le match est allé à son terme. Pour une stratégie standard, filtrer standard_90min = 1 et vérifier les règles de règlement du bookmaker. Un match rejoué est compté une fois. Les mi-temps complémentaires sont dans football_data_details.csv. Les colonnes raw décrivent la source brute, sans correction.

Les heures sont interprétées en heure de Paris pour le JSON et de Londres pour Football-Data, puis converties en UTC. Les arbitrages d’horaires sont documentés dans time_conflicts.csv. Les identifiants natifs, les stades, la possession et les hors-jeu sont absents. Les champs manquants se recoupent. Voir missing_data.csv et missing_odds.csv. La double chance et le BTTS sont indisponibles. Les sélections 1, X et 2 correspondent à domicile, nul et extérieur. Le handicap est signé du point de vue du domicile. Les 2660 lignes de moyennes et maxima sont distinctes des prix individuels. Lignes agrégées à écarter pour incohérence ou donnée incomplète (1) :

- FRA_L1_2016_FC_METZ__FC_NANTES · asian_handicap · away · pre_closing

## Provenance et droits

[OpenFootball](https://github.com/openfootball/football.json), JSON déclaré CC0 pour les résultats, dates et journées. Contrôle par Football-Data.

[Football-Data](https://football-data.co.uk/francem.php) fournit les statistiques, prix et compléments. Les [conditions annoncées](https://football-data.co.uk/data.php) réservent les données à la prédiction des matchs de championnat. Obtenir les autorisations avant publication ou exploitation commerciale. Les autres licences ne couvrent pas ces données. Les URL, dates et empreintes sont dans source_manifest.csv. source_line compte l’en-tête comme ligne 1, json_index commence à 0. collected_at est le téléchargement UTC. published_at reste inconnu pour tous les prix. Ces archives ne prouvent pas la disponibilité d’une cote à une minute donnée.
