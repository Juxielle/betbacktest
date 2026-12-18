# Ligue 1 · 2013-2014

Vérification du 17 décembre 2026. Saison régulière, hors barrages de promotion et relégation. 20 clubs, 38 journées au calendrier. Nantes–Bastia du 10 août 2013 a fini à 2-0 sur le terrain. Le bénéfice de la rencontre a été attribué à Bastia par décision administrative.

| Contrôle | Nombre |
|---|---:|
| Matchs effectivement disputés et collectés | 380 |
| Résultats officiels | 380 |
| Matchs avec au moins un 1N2 complet avant clôture | 380 |
| Matchs manquants, sans issue ou sans prix | 0 |
| Matchs sans exception administrative ou interruption définitive signalée | 379 |
| Mi-temps disponibles séparément | 380 |
| Heures UTC manquantes | 380 |
| Cotes individuelles retenues | 10257 |
| Avant clôture | 9117 |
| Clôture | 1140 |
| 1N2 | 10257 |
| Total 2,5 buts | 0 |
| Handicap asiatique | 0 |
| Cellules de prix absentes ou exclues | 3 |
| Statistiques par paire domicile et extérieur | 2280 |
| Paires manquantes sur les six catégories suivies | 0 |

## Utilisation dans BETLAB

Les 21 CSV ont été chargés dans MySQL 8.0.46 par LOAD DATA INFILE. Les jointures et effectifs figurent dans mysql_check.txt. Le script LOCAL s’exécute depuis le dossier de saison dans une base de transit vide. Les champs vides valent NULL. Les rapports sans ligne après l’en-tête indiquent une liste vide.

Consulter outcomes.csv pour le résultat officiel (home, draw ou away). score_on_field indique le score sur le terrain, y compris à l’interruption. matches.csv contient les scores à 90 minutes uniquement si le match est allé à son terme. Pour une stratégie standard, filtrer standard_90min = 1 et vérifier les règles de règlement du bookmaker. Un match rejoué est compté une fois. Les mi-temps complémentaires sont dans football_data_details.csv. Les colonnes raw décrivent la source brute, sans correction.

Les heures sont interprétées en heure de Paris pour le JSON et de Londres pour Football-Data, puis converties en UTC. Les arbitrages d’horaires sont documentés dans time_conflicts.csv. Les identifiants natifs, les stades, la possession et les hors-jeu sont absents. Les champs manquants se recoupent. Voir missing_data.csv et missing_odds.csv. La double chance et le BTTS sont indisponibles. Les sélections 1, X et 2 correspondent à domicile, nul et extérieur. Le handicap est signé du point de vue du domicile. Les 2640 lignes de moyennes et maxima sont distinctes des prix individuels. Lignes agrégées à écarter pour incohérence ou donnée incomplète (0) :

Aucune.

## Provenance et droits

[Contributeurs de Wikipédia en italien, Ligue 1 2013-2014](https://it.wikipedia.org/w/index.php?oldid=152991552). Les tableaux aller-retour ont été transformés en rencontres orientées et les clubs normalisés. Ces adaptations relèvent de la [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Historique des auteurs sur la page. Les journées retour ont été contrôlées par confrontation des dates et des affiches. Les dates ont été recoupées avec le CSV Soccerverse de footballcsv/france et Football-Data. Vérifier les droits du cache avant réutilisation commerciale.

[Football-Data](https://football-data.co.uk/francem.php) fournit les statistiques, prix et compléments. Les [conditions annoncées](https://football-data.co.uk/data.php) réservent les données à la prédiction des matchs de championnat. Obtenir les autorisations avant publication ou exploitation commerciale. Les autres licences ne couvrent pas ces données. Les URL, dates et empreintes sont dans source_manifest.csv. source_line compte l’en-tête comme ligne 1, json_index commence à 0. collected_at est le téléchargement UTC. published_at reste inconnu pour tous les prix. Ces archives ne prouvent pas la disponibilité d’une cote à une minute donnée.
