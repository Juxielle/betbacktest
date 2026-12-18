# Coupe du monde masculine de la FIFA 2018

Collecte contrôlée le 17 décembre 2026. Phase finale du 2018-06-14 au 2018-07-15. Éliminatoires exclus.

Sur 64 rencontres attendues, 64 résultats et 64 triplets 1N2 sont disponibles. Aucun match, score ou triplet ne manque. Pour 64 matchs, au moins un même bookmaker couvre les trois issues. Pour les 0 autres, les prix combinent plusieurs opérateurs. Les huit statistiques suivies sont disponibles pour les deux équipes de chaque rencontre, soit 512 paires et aucune paire manquante.

| Marché | Prix retenus | Matchs couverts |
|---|---:|---:|
| 1X2 | 2112 | 64 |
| asian_handicap | 2526 | 64 |
| total_goals | 3620 | 64 |
| double_chance | 576 | 64 |
| draw_no_bet | 256 | 64 |
| BTTS | 384 | 64 |

Sur 9474 prix dans odds.csv, 2944 n’ont pas d’heure de publication. 0 prix invalides sont isolés dans missing_odds.csv. Les marchés absents et les autres lacunes sont dénombrés par unité dans missing_data.csv. Les archives de mouvements comptent 118710 observations antérieures au coup d’envoi, 22 classées tardives et 24476 en direct.

## Utilisation et contrôles

- matches.csv contient le score à 90 minutes, le score cumulé après prolongation et les tirs au but séparés. outcomes.csv donne le vainqueur. La date du match est locale. Utiliser kickoff_datetime_utc de match_sources.csv pour les rapprochements horaires.
- odds.csv contient les prix par sélection. Les suffixes first, last et single désignent la première, dernière ou unique observation retenue par opérateur, phase et ligne. La ligne du handicap est celle du domicile. Les phases early et instant correspondent aux deux périodes avant match du fournisseur. Les maxima closing_max ne garantissent aucune simultanéité.
- Les historiques prematch et inplay disponibles conservent l’ordre du fournisseur, tout comme archive_matches et archive_statistics. Si inverted vaut 1, inverser les équipes et le signe du handicap domicile pour comparer aux fichiers normalisés. Ces historiques recouvrent les prix normalisés. Ne pas les additionner. Pour une simulation chronologique, retenir uniquement filter_status égal à valid et vérifier la date de décision. Le filtre exclut les observations à partir du premier des deux horaires de coup d’envoi disponibles.
- Les 27 CSV ont été importés et comptés sous MySQL 8.0.46. Les contrôles incluent les jointures, les doublons, les scores et les cotes. Importer le SQL dans une base vide par édition. Reprendre par match_id et odds_id, en complétant les champs absents sans remplacer les lignes existantes. Consulter SOURCES.md pour les corrections et les licences.
