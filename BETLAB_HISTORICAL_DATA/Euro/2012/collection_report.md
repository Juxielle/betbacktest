# Euro masculin 2012 · Phase finale

Du 2012-06-08 au 2012-07-01. Collecte vérifiée le 17 décembre 2026. 31 rencontres sur 31 attendues, 31 résultats, 31 matchs avec les trois prix 1N2 chez un même opérateur et 1271 cotes individuelles. Les huit indicateurs statistiques couvrent 248 paires d’équipes. Les 82 valeurs issues du décompte des événements par joueur sont signalées séparément. Les 93 maxima de clôture sont inclus dans le total des cotes.

## Données manquantes

| Champ ou marché | Manquants | Unité |
|---|---:|---|
| results | 0 | match |
| statistics | 0 | pair |
| published_at | 1271 | price |
| excluded_price | 0 | price |
| 1X2 | 0 | match |
| double_chance | 0 | match |
| total_goals | 0 | match |
| BTTS | 31 | match |
| draw_no_bet | 0 | match |
| asian_handicap | 31 | match |
| european_handicap | 31 | match |
| correct_score | 31 | match |
| HT_1X2 | 31 | match |
| HT_total_goals | 31 | match |
| total_goals_0.5 | 31 | match |
| total_goals_1.5 | 0 | match |
| total_goals_2.5 | 0 | match |
| total_goals_3.5 | 0 | match |
| total_goals_4.5 | 31 | match |

Chaque marché est compté par match sans prix disponible. Les unités et les marchés se recoupent. Les champs vides de prolongation et de tirs au but sont sans objet quand la rencontre se termine avant ces étapes.

## Contrôle et reprise

Les scores à 90 minutes, après prolongation et aux tirs au but sont distincts. Le score après prolongation est cumulatif. Les horaires proviennent du calendrier UEFA. La date de collecte des prix ne renseigne pas leur heure de publication. Ne pas déduire une heure d’ouverture ou de clôture des lignes pre_match.

Les 21 CSV ont été importés et comptés sous MySQL 8.0.46. Contrôles des journées, des résultats, de l’unicité, des cotes et des jointures. Exécuter import_mysql8.sql dans une base de transit vide depuis ce dossier. Compléter par match_id et odds_id sans réécrire les lignes existantes. Les statistiques brutes conservent les codes UEFA et les champs vides du fournisseur.
