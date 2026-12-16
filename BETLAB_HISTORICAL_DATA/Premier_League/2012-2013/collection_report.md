# Premier League anglaise · 2012-2013

**Lot 03 vérifié le 16 décembre 2026.** Les 20 clubs ont chacun joué 19 fois à domicile et 19 fois à l’extérieur entre le 18 août 2012 et le 19 mai 2013. Les 380 affiches attendues (20 × 19) sont distinctes. Les 38 journées comprennent chacune dix matchs et vingt clubs distincts, reports inclus.

| Indicateur | Couverture |
|---|---:|
| Matchs, dates et scores à 90 minutes concordants | 380 / 380 |
| Matchs manquants, sans résultat ou sans cote 1N2 | 0 |
| Buts | 1 063 |
| Mi-temps OpenFootball | 345 / 380 |
| Mi-temps supplémentaires chez Football-Data | 35 / 35 |
| Matchs avec cotes nominatives 1N2 | 380 / 380 |
| Cotes individuelles (10 bookmakers, deux relevés pour Pinnacle) | 12 534 |
| Cotes dont l’heure de publication est connue | 0 / 12 534 |
| Statistiques disponibles (6 catégories par match) | 2 280 / 3 040 |
| Statistiques absentes (possession et hors-jeu) | 760 paires |
| Stades et identifiants natifs des matchs absents | 380 de chaque |

## Contrôles et limites

Les scores finaux et dates concordent entre OpenFootball, FootballCSV et Football-Data. Les deux premiers projets peuvent partager une origine. Les 38 journées concordent entre JSON et CSV. Les heures UTC sont calculées en supposant que les heures publiées sont locales à Londres, avec passage à l’heure d’été. Aucune vérification indépendante des heures. Les scores de prolongations et tirs au but sont sans objet.

Les 345 mi-temps renseignées dans matches.csv concordent avec Football-Data. Pour les 35 autres, football_data_details.csv fournit les scores séparément avec missing_in_openfootball = 1. Les champs vides ne valent jamais zéro. Les deux rapports de matchs sans résultat ou sans cote ont seulement leur en-tête car aucun match ne correspond.

**Restriction de réutilisation.** Réserver odds.csv, odds_aggregates.csv, statistics.csv et football_data_details.csv à l’étude interne de prédiction des matchs de championnat. Ne pas les redistribuer ni les intégrer au SaaS sans autorisation. Les fichiers de base des compétitions, saisons, équipes, journées et matchs proviennent des projets CC0.

Football-Data fournit 11 394 prix avant clôture et 1 140 prix de clôture Pinnacle. Les colonnes PSH, PSD et PSA correspondent au premier relevé et PSCH, PSCD et PSCA à la clôture. Filtrer odds_type sur pre_closing ou closing pour les distinguer. Les trois prix Ladbrokes du 25 août 2012 (Manchester United – Fulham) et les trois prix Gamebookers du 1er septembre 2012 (Manchester City – Queens Park Rangers) manquent. Ces six prix n’ont pas été estimés. Aucun horaire individuel ne prouve la disponibilité au coup d’envoi. Ne pas les utiliser dans une simulation exigeant cette preuve. Les 2 660 lignes Betbrain contiennent des moyennes et maxima pour 1N2, total 2,5 et handicap asiatique. Elles ne constituent pas des offres identifiées. Les autres marchés et champs absents sont recensés dans missing_data.csv. Les catégories se recoupent et ne doivent pas être additionnées.

## Validation MySQL

Les 15 CSV ont été chargés dans MySQL Community 8.0.46 avec LOAD DATA INFILE en mode serveur local isolé. La jointure des matchs, équipes, journées et cotes restitue 380 matchs et 12 534 cotes distinctes, de 1,12 à 26,18. Le fichier import_mysql8.sql emploie la variante LOCAL pour une base de transit vide côté client. Cette variante dépend des réglages du client et du serveur. Les comptages figurent dans mysql_check.txt.

<!-- BETLAB-LOCAL -->
## Vérification locale du 2026-12-16

Archive fournie `BETLAB_HISTORICAL_DATA_Lot_03.zip` · SHA-256 `42d2ebb8381596625b7540ca5437cb92e0891890e2851358cc7516f4dbc068f4`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | 380 / 380 |
| Résultats finaux | 380 |
| Buts | 1063 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 12534 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 12534 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 35 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `b4ff290498cfd29da94e2e5ad0e2168299a82a1964bc4ce2c421b61b9bdd3c46` |
| [competitions.csv](competitions.csv) | 1 | `7ab5cad1a025661c6f679fcb20c42b91fadb654e2b128e1d4cf1b297a58edde6` |
| [football_data_details.csv](football_data_details.csv) | 380 | `d1ab365a3162787fcf854f7f6b9a6c8922141640436ac86be0e5f0dfb8a6d2c6` |
| [match_sources.csv](match_sources.csv) | 380 | `e9e058281d27229782784b591ac3d62b8a1de8d21112f15e25ae187ff0ac5c1f` |
| [matches.csv](matches.csv) | 380 | `b7c1c6a6bf796079b67fed8316187ef63184ac2b64612916024a59334f961439` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 22 | `48f66d4b1940af6285fc7d0d1400e74a2b006983fdf1ef84c29f2c84df63623f` |
| [odds.csv](odds.csv) | 12534 | `586c41eca20c2496004410c375985e03dedf71a6d5de6f616b56b7cd0cbffc41` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `8908d9a6abe10790735453360ebb4d234e2306b645829d0ce08c8cdc93300996` |
| [rounds.csv](rounds.csv) | 38 | `81fc7060067233639fc4c46d34881ee295fe2a8920566f4f9f822cae95ea852c` |
| [seasons.csv](seasons.csv) | 1 | `b5a3dde5cda3e74cf43bbf61631de49a7cc21d433f24b6c10845735e253276e3` |
| [source_manifest.csv](source_manifest.csv) | 5 | `b3b9ff4bfbc5e61c79574d37855e35d23ecf384eed30bc4439f00b241f638b8b` |
| [statistics.csv](statistics.csv) | 2280 | `9832c6bcb17d25310ae85f553645d7fe9eb8035d9b9422494f8afe477e103a6f` |
| [teams.csv](teams.csv) | 20 | `70bf0142a2fdc6edf0340c7daf4e23be4976dcfbefd4bb424521fe0f9b466f75` |
