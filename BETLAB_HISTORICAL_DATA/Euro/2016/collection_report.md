# Euro masculin 2016 · Phase finale

Du 2016-06-10 au 2016-07-10. Collecte vérifiée le 17 décembre 2026. 51 rencontres sur 51 attendues, 51 résultats, 51 matchs avec les trois prix 1N2 chez un même opérateur et 1999 cotes individuelles. Les huit indicateurs statistiques couvrent 408 paires d’équipes. Le supplément de 84 329 relevés anonymisés est exclu du total des cotes individuelles.

## Données manquantes

| Champ ou marché | Manquants | Unité |
|---|---:|---|
| results | 0 | match |
| statistics | 0 | pair |
| published_at | 1999 | price |
| excluded_price | 0 | price |
| 1X2 | 0 | match |
| double_chance | 0 | match |
| total_goals | 0 | match |
| BTTS | 0 | match |
| draw_no_bet | 11 | match |
| asian_handicap | 51 | match |
| european_handicap | 51 | match |
| correct_score | 51 | match |
| HT_1X2 | 51 | match |
| HT_total_goals | 51 | match |
| total_goals_0.5 | 51 | match |
| total_goals_1.5 | 0 | match |
| total_goals_2.5 | 0 | match |
| total_goals_3.5 | 0 | match |
| total_goals_4.5 | 51 | match |

Chaque marché est compté par match sans prix disponible. Les unités et les marchés se recoupent. Les champs vides de prolongation et de tirs au but sont sans objet quand la rencontre se termine avant ces étapes.

## Contrôle et reprise

Les scores à 90 minutes, après prolongation et aux tirs au but sont distincts. Le score après prolongation est cumulatif. Les horaires proviennent du calendrier UEFA. La date de collecte des prix ne renseigne pas leur heure de publication. Ne pas déduire une heure d’ouverture ou de clôture des lignes pre_match.

Les 22 CSV ont été importés et comptés sous MySQL 8.0.46. Contrôles des journées, des résultats, de l’unicité, des cotes et des jointures. Exécuter import_mysql8.sql dans une base de transit vide depuis ce dossier. Compléter par match_id et odds_id sans réécrire les lignes existantes. Les statistiques brutes conservent les codes UEFA et les champs vides du fournisseur.
