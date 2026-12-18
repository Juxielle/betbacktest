# La Liga · 2025-2026

Contrôle du 17 décembre 2026. Du 2025-08-15 au 2026-05-24, 20 clubs et 38 journées de dix matchs. Les 380 affiches domicile–extérieur sont uniques. Les scores finaux de Football-Data concordent avec OpenFootball.

| Indicateur | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec au moins un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1024 |
| Mi-temps à consulter dans le complément Football-Data | 15 |
| Matchs avec stade renseigné | 380 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 25339 |
| Avant clôture | 12684 |
| Clôture | 12655 |
| 1N2 | 18003 |
| Total 2,5 buts | 3670 |
| Handicap asiatique | 3666 |
| Cases de prix vides ou exclues parmi les colonnes proposées | 4301 |
| Lignes agrégées distinctes des offres individuelles | 5320 |
| Statistiques par paire domicile/extérieur | 2 280 |

## Décisions et contrôles

Football-Data signale des prix Pinnacle potentiellement obsolètes depuis le 23 juillet 2025. Exclure les 2 639 prix Pinnacle pour les analyses sensibles à la fraîcheur. Deux cotes à zéro et huit prix sans ligne de handicap ont été isolés.

Le fichier match_sources.csv précise les sources par champ. L’index JSON commence à 0, la première ligne CSV correspond à l’en-tête. venues.csv contient les stades tels que publiés. Les horaires sont interprétés en heure de Madrid et ceux de Football-Data en heure de Londres. time_conflicts.csv conserve les divergences. En cas de conflit, l’heure UTC est renseignée seulement si OpenFootball et Football-Data concordent après conversion. discrepancies.csv recense les écarts de dates ou de scores. Les mi-temps absentes du socle sont disponibles dans football_data_details.csv avec missing_in_openfootball = 1. Aucun identifiant de match natif commun. Les identifiants BETLAB sont textuels.

MySQL 8.0.46 a chargé les 19 CSV par LOAD DATA INFILE. mysql_check.txt donne les nombres de lignes et le résultat des jointures. Le script LOCAL s’exécute dans une base de transit vide par saison. Les cellules vides représentent les valeurs manquantes ou sans objet. Les listes vides gardent leur en-tête.

Les sélections 1, X et 2 désignent domicile, nul et extérieur. Le handicap est signé du point de vue du domicile. Les prix non utilisables figurent dans missing_odds.csv. La possession et les hors-jeu manquent pour 380 matchs, soit 760 paires. BTTS et double chance sont absents. Les catégories de missing_data.csv se recoupent. Aucune valeur estimée. Exclure des analyses les lignes agrégées incomplètes ou incohérentes suivantes (8).
- ESP_L1_2025_RCD_MALLORCA__VALENCIA_CF · asian_handicap · home · pre_closing
- ESP_L1_2025_RCD_MALLORCA__VALENCIA_CF · asian_handicap · away · pre_closing
- ESP_L1_2025_GIRONA_FC__REAL_BETIS · asian_handicap · home · pre_closing
- ESP_L1_2025_GIRONA_FC__REAL_BETIS · asian_handicap · away · pre_closing
- ESP_L1_2025_ELCHE_CF__ATLETICO_DE_MADRID · asian_handicap · home · pre_closing
- ESP_L1_2025_ELCHE_CF__ATLETICO_DE_MADRID · asian_handicap · away · pre_closing
- ESP_L1_2025_LEVANTE_UD__SEVILLA_FC · asian_handicap · home · pre_closing
- ESP_L1_2025_LEVANTE_UD__SEVILLA_FC · asian_handicap · away · pre_closing

## Attribution et réutilisation

- [Contributeurs de Wikipédia en espagnol, Primera División de España, édition 2025-2026](https://es.wikipedia.org/w/index.php?oldid=176000874). Tableaux de journées transformés et normalisés, stades, horaires et vérifications. Adaptations de cette source sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Historique des auteurs accessible sur la page.
- [OpenFootball](https://github.com/openfootball/football.json), JSON déclaré CC0, résultats, journées et horaires.
- [Football-Data](https://football-data.co.uk/data.php) limite l’usage à la prédiction de matchs de championnat. Réserver les prix, statistiques, compléments et contrôles associés à cette étude. Obtenir les droits avant redistribution ou exploitation commerciale. Les autres sources ne confèrent pas de licence sur ces fichiers. collected_at est la date de téléchargement UTC. published_at est inconnu pour tous les prix. Aucun prix ne prouve à lui seul sa disponibilité à un instant précis.
