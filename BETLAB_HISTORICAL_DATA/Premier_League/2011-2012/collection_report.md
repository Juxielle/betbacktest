# Premier League anglaise · 2011-2012

**Lot 02 vérifié le 16 décembre 2026.** Les 20 clubs ont chacun joué 19 fois à domicile et 19 fois à l’extérieur entre le 13 août 2011 et le 13 mai 2012. Les 380 affiches attendues (20 × 19) sont distinctes. Les 38 journées comprennent chacune dix matchs et vingt clubs distincts, reports inclus.

| Indicateur | Couverture |
|---|---:|
| Matchs, dates et scores à 90 minutes concordants | 380 / 380 |
| Matchs manquants, sans résultat ou sans cote 1N2 | 0 |
| Buts | 1 066 |
| Mi-temps OpenFootball | 353 / 380 |
| Mi-temps supplémentaires chez Football-Data | 27 / 27 |
| Matchs avec cotes nominatives 1N2 | 380 / 380 |
| Cotes individuelles (10 bookmakers × 3 issues × 380) | 11 400 |
| Cotes dont l’heure de publication est connue | 0 / 11 400 |
| Statistiques disponibles (6 catégories par match) | 2 280 / 3 040 |
| Statistiques absentes (possession et hors-jeu) | 760 paires |
| Stades et identifiants natifs des matchs absents | 380 de chaque |

## Contrôles et limites

Les scores finaux et dates concordent entre OpenFootball, FootballCSV et Football-Data. Les deux premiers projets peuvent partager une origine. Les 38 journées concordent entre JSON et CSV. Le match Tottenham–Everton du 11 janvier 2012 reste en journée 1. Les heures UTC sont calculées en supposant que les heures publiées sont locales à Londres, avec passage à l’heure d’été. Aucune vérification indépendante des heures. Les scores de prolongations et tirs au but sont sans objet.

Les 353 mi-temps renseignées dans matches.csv concordent avec Football-Data. Pour les 27 autres, football_data_details.csv fournit les scores séparément avec missing_in_openfootball = 1. Les champs vides ne valent jamais zéro. Les deux rapports de matchs sans résultat ou sans cote ont seulement leur en-tête car aucun match ne correspond.

**Restriction de réutilisation.** Réserver odds.csv, odds_aggregates.csv, statistics.csv et football_data_details.csv à l’étude interne de prédiction des matchs de championnat. Ne pas les redistribuer ni les intégrer au SaaS sans autorisation. Les fichiers de base des compétitions, saisons, équipes, journées et matchs proviennent des projets CC0.

Les 11 400 prix sont indiqués avant clôture par le fournisseur. Aucun horaire individuel ne prouve la disponibilité au coup d’envoi. Ne pas les utiliser dans une simulation exigeant cette preuve. Les 2 660 lignes Betbrain contiennent des moyennes et maxima pour 1N2, total 2,5 et handicap asiatique. Elles ne constituent pas des offres identifiées. Les autres marchés et champs absents sont recensés dans missing_data.csv. Les catégories se recoupent et ne doivent pas être additionnées.

## Validation MySQL

Les 15 CSV ont été chargés dans MySQL Community 8.0.46 avec LOAD DATA INFILE en mode serveur local isolé. La jointure des matchs, équipes, journées et cotes restitue 380 matchs et 11 400 cotes distinctes, de 1,11 à 29. Le fichier import_mysql8.sql emploie la variante LOCAL pour une base de transit vide côté client. Cette variante dépend des réglages du client et du serveur. Les comptages figurent dans mysql_check.txt.

<!-- BETLAB-LOCAL -->
## Vérification locale du 2026-12-16

Archive fournie `Premier_League_2011-2012.zip` · SHA-256 `683dd8e80f8d83e0c21a69b756bed481a2c0caa904fa12babd5372bf910422a1`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | 380 / 380 |
| Résultats finaux | 380 |
| Buts | 1066 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 11400 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 11400 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 27 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `28591d043f2ff322ba6e74b08ec4c965c45387f873acba1d15c995ff2aebd263` |
| [competitions.csv](competitions.csv) | 1 | `dd4f60749485e5925f3141922e55f6bd9dc4a0298622bffc20df7a8c7a55143e` |
| [football_data_details.csv](football_data_details.csv) | 380 | `3b747bf3397baf02d55a793f3db85a651623ad0e131d1d1a6a1b8d208f64f05f` |
| [match_sources.csv](match_sources.csv) | 380 | `24be645959bdd6366b61077fc98dd438614cab682ddabaf6d90e65dbd64774bf` |
| [matches.csv](matches.csv) | 380 | `3cae18fbf54a467399e05486a9ff96897b26dc2cd089943cdef30eb80e17e1aa` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 20 | `904d7b8451a0b705f3a5d88b5de0fdd9e726ccdca52218d3f0724a3c108fabd2` |
| [odds.csv](odds.csv) | 11400 | `74ffe3ccf3ea4b7bff93f0143e87c87e6b9e1e082f98078a99827baedf2018ee` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `5254f1f061373bbae917867b1fac842a9689c131c507c340f2ed0e7429c6eedc` |
| [rounds.csv](rounds.csv) | 38 | `7dd0586ea0f18665fc0380f79ffecc17c48b49666065dfb7ff4eb9730cae86c1` |
| [seasons.csv](seasons.csv) | 1 | `1d6761fe6b0d842f13bdf51e45ece9fcf577e98359f8989ca86a8ad30a9e8b90` |
| [source_manifest.csv](source_manifest.csv) | 5 | `dcccb97677cee84f630d3192b8ea70b3fbd119cd27ee405a0eac0bd360a264b3` |
| [statistics.csv](statistics.csv) | 2280 | `94b6b9671b055678f7905fb787f919a34bcfd0040841517b2ff2013c05dceafb` |
| [teams.csv](teams.csv) | 20 | `38a38fed3b342ab0bc3a84fa96df0b2441e2d221c4fd460200806adc0d9ac24c` |
