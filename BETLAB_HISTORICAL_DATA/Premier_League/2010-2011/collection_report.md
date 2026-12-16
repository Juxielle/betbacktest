# Premier League anglaise · 2010-2011

**Lot 01 vérifié le 16 décembre 2026.** Les 20 clubs ont chacun joué 19 fois à domicile et 19 fois à l’extérieur entre le 14 août 2010 et le 22 mai 2011. Les 380 affiches attendues (20 × 19) sont distinctes. Les 38 journées comprennent chacune dix matchs et vingt clubs distincts, reports inclus.

| Indicateur | Couverture |
|---|---:|
| Matchs, dates et scores à 90 minutes concordants | 380 / 380 |
| Matchs manquants, sans résultat ou sans cote 1N2 | 0 |
| Buts | 1 063 |
| Mi-temps OpenFootball | 355 / 380 |
| Mi-temps supplémentaires chez Football-Data | 25 / 25 |
| Matchs avec cotes nominatives 1N2 | 380 / 380 |
| Cotes individuelles (10 bookmakers × 3 issues × 380) | 11 400 |
| Cotes dont l’heure de publication est connue | 0 / 11 400 |
| Statistiques disponibles (6 catégories par match) | 2 280 / 3 040 |
| Statistiques absentes (possession et hors-jeu) | 760 paires |
| Stades et identifiants natifs des matchs absents | 380 de chaque |

## Contrôles et limites

Les scores finaux et dates concordent entre OpenFootball, FootballCSV et Football-Data. Les deux premiers projets peuvent partager une origine. Les 38 journées concordent entre JSON et CSV. Le match Blackpool–Manchester United du 25 janvier reste en journée 16. Les heures UTC sont calculées en supposant que les heures publiées sont locales à Londres, avec passage à l’heure d’été. Aucune vérification indépendante des heures. Les scores de prolongations et tirs au but sont sans objet.

Les 355 mi-temps renseignées dans matches.csv concordent avec Football-Data. Pour les 25 autres, football_data_details.csv fournit les scores séparément avec missing_in_openfootball = 1. Les champs vides ne valent jamais zéro. Les deux rapports de matchs sans résultat ou sans cote ont seulement leur en-tête car aucun match ne correspond.

**Restriction de réutilisation.** Réserver odds.csv, odds_aggregates.csv, statistics.csv et football_data_details.csv à l’étude interne de prédiction des matchs de championnat. Ne pas les redistribuer ni les intégrer au SaaS sans autorisation. Les fichiers de base des compétitions, saisons, équipes, journées et matchs proviennent des projets CC0.

Les 11 400 prix sont indiqués avant clôture par le fournisseur. Aucun horaire individuel ne prouve la disponibilité au coup d’envoi. Ne pas les utiliser dans une simulation exigeant cette preuve. Les 2 660 lignes Betbrain contiennent des moyennes et maxima pour 1N2, total 2,5 et handicap asiatique. Elles ne constituent pas des offres identifiées. Les autres marchés et champs absents sont recensés dans missing_data.csv. Les catégories se recoupent et ne doivent pas être additionnées.

## Validation MySQL

Les 15 CSV ont été chargés dans MySQL Community 8.0.46 avec LOAD DATA INFILE en mode serveur local isolé. La jointure des matchs, équipes, journées et cotes restitue 380 matchs et 11 400 cotes distinctes, de 1,08 à 29. Le fichier import_mysql8.sql emploie la variante LOCAL pour une base de transit vide côté client. Cette variante dépend des réglages du client et du serveur. Les comptages figurent dans mysql_check.txt.

<!-- BETLAB-LOCAL -->
## Vérification locale du 2026-12-16

Archive fournie `BETLAB_HISTORICAL_DATA_Lot_03.zip` · SHA-256 `42d2ebb8381596625b7540ca5437cb92e0891890e2851358cc7516f4dbc068f4`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | 380 / 380 |
| Résultats finaux | 380 |
| Buts | 1063 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 11400 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 11400 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 25 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `bbc2340db23fda84329ddcf8a0f982ad8ed661b4aa7c79dceb989c490f8bcdb0` |
| [competitions.csv](competitions.csv) | 1 | `a381428175c28370c1890ecfddba160275bfecf9134b4755b9259cab2b1b3cfe` |
| [football_data_details.csv](football_data_details.csv) | 380 | `5a32112c2528e23a492356aa8e30d893c5e42fe154b6c2fb483f39c379a28142` |
| [match_sources.csv](match_sources.csv) | 380 | `6b111d46d6d32acca00c098eec40f9c08d09c4744f86739c10720e83b213e9e0` |
| [matches.csv](matches.csv) | 380 | `fd41dec9c6fb88483aacd4dfb74ea776bb4bb912b82c0da291d9ad4d8b471854` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 20 | `910fb2a5280b72c523601ef9d66879cfdd6f1c090bf581942619a69e162e1fce` |
| [odds.csv](odds.csv) | 11400 | `510b3f89d1b6a983344bb87e38441baeeb8857e6c324f86714ec2941f54adb4b` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `2884457b4d9b437c8e0b6491248a71f83a4251857a7bec37dae89d9f0a5fd872` |
| [rounds.csv](rounds.csv) | 38 | `6ae15cd46a25d24ab4ddbe225038ff7569f34fca6d7932e4f1d0aa4ffdcd99f7` |
| [seasons.csv](seasons.csv) | 1 | `ce60fb1b4e2bd59f12f660f850cf8737a50abcd8088c87452c81832937635776` |
| [source_manifest.csv](source_manifest.csv) | 5 | `114bdcc943ebcd8d41032f970b7ada0fe1c5fcb1b37c3a040ff437b6fff61a60` |
| [statistics.csv](statistics.csv) | 2280 | `e42ce8b0d82fa3cfc8835788e24fd03c4f2b99ded004baac93f6e4a5ffed4f71` |
| [teams.csv](teams.csv) | 20 | `a75c61a1747eba6c96deb1c68ed9ede2c75f6f5f8716159d14df3743943727eb` |
