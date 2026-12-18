# Coupe du monde masculine de la FIFA 2026

Collecte contrôlée le 17 décembre 2026. Phase finale du 2026-06-11 au 2026-07-19. Éliminatoires exclus.

Sur 104 rencontres attendues, 104 résultats et 104 triplets 1N2 sont disponibles. Aucun match, score ou triplet ne manque. Pour 104 matchs, au moins un même bookmaker couvre les trois issues. Pour les 0 autres, les prix combinent plusieurs opérateurs. Les huit statistiques suivies sont disponibles pour les deux équipes de chaque rencontre, soit 832 paires et aucune paire manquante.

| Marché | Prix retenus | Matchs couverts |
|---|---:|---:|
| 1X2 | 4032 | 104 |
| asian_handicap | 6054 | 104 |
| total_goals | 8824 | 104 |
| double_chance | 1459 | 104 |
| draw_no_bet | 790 | 104 |
| BTTS | 1024 | 104 |

Sur 22183 prix dans odds.csv, 7881 n’ont pas d’heure de publication. 14 prix invalides sont isolés dans missing_odds.csv. Les marchés absents et les autres lacunes sont dénombrés par unité dans missing_data.csv. Les archives de mouvements comptent 182429 observations antérieures au coup d’envoi, 794 classées tardives et 215555 en direct.

## Utilisation et contrôles

- matches.csv contient le score à 90 minutes, le score cumulé après prolongation et les tirs au but séparés. outcomes.csv donne le vainqueur. La date du match est locale. Utiliser kickoff_datetime_utc de match_sources.csv pour les rapprochements horaires.
- odds.csv contient les prix par sélection. Les suffixes first, last et single désignent la première, dernière ou unique observation retenue par opérateur, phase et ligne. La ligne du handicap est celle du domicile. Les phases early et instant correspondent aux deux périodes avant match du fournisseur. Les maxima closing_max ne garantissent aucune simultanéité.
- Les historiques prematch et inplay disponibles conservent l’ordre du fournisseur, tout comme archive_matches et archive_statistics. Si inverted vaut 1, inverser les équipes et le signe du handicap domicile pour comparer aux fichiers normalisés. Ces historiques recouvrent les prix normalisés. Ne pas les additionner. Pour une simulation chronologique, retenir uniquement filter_status égal à valid et vérifier la date de décision. Le filtre exclut les observations à partir du premier des deux horaires de coup d’envoi disponibles.
- Les 27 CSV ont été importés et comptés sous MySQL 8.0.46. Les contrôles incluent les jointures, les doublons, les scores et les cotes. Importer le SQL dans une base vide par édition. Reprendre par match_id et odds_id, en complétant les champs absents sans remplacer les lignes existantes. Consulter SOURCES.md pour les corrections et les licences.
