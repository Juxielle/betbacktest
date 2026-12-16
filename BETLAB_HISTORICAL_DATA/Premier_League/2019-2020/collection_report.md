# Premier League · 2019-2020

Lot 010 vérifié le 16 décembre 2026. Du 2019-08-09 au 2020-07-26, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1034 |
| Mi-temps fournies séparément par Football-Data | 21 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 19760 |
| Avant clôture | 9880 |
| Clôture | 9880 |
| 1N2 | 13680 |
| Total 2,5 buts | 3040 |
| Handicap asiatique | 3040 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 0 |
| Lignes agrégées, hors cotes individuelles | 5320 |
| Statistiques par paire domicile/extérieur | 2 280 |

## Utilisation et limites

Les 17 CSV ont été importés dans MySQL 8.0.46 via LOAD DATA INFILE. Le script client utilise LOCAL dans une base de transit vide par saison. Voir mysql_check.txt. Les CSV sans ligne de données signalent une liste vide. Les cellules vides représentent des valeurs inconnues ou sans objet.

Les fichiers source_manifest.csv et match_sources.csv précisent les URL, empreintes et positions. Les heures du JSON sont interprétées en heure de Londres. Les divergences avec Football-Data figurent dans time_conflicts.csv. Les mi-temps absentes du socle ouvert sont dans football_data_details.csv, indicateur missing_in_openfootball. Les stades, la possession et les hors-jeu manquent pour 380 rencontres, soit 760 paires statistiques absentes. Consulter missing_data.csv pour les marchés absents, dont BTTS et double chance.

Les codes 1, X et 2 désignent domicile, nul et extérieur. Le handicap est signé du point de vue du domicile pour les deux sélections. Les agrégats indiquent moyenne et maximum. Exclure les lignes agrégées incomplètes ou incohérentes signalées ci-dessous (0). Le nombre de bookmakers peut être inconnu.


Les colonnes de missing_odds.csv conservent la référence de chaque prix absent ou exclu. 0 valeurs non vides ont été écartées (prix inférieur ou égal à 1 ou handicap sans ligne). Aucune estimation. Les absences sont comptées par catégorie, sans additionner les catégories qui se recoupent.

OpenFootball et FootballCSV déclarent leurs données ouvertes. Football-Data limite l’usage à la prédiction de matchs de championnat (https://football-data.co.uk/data.php). Réserver les cotes, agrégats, statistiques, compléments et relevés d’anomalies à cette étude. Obtenir les droits avant diffusion ou intégration commerciale. collected_at date le téléchargement en UTC. Aucun published_at individuel n’est fourni. Écarter ces prix des simulations exigeant une preuve de disponibilité à un instant précis.

<!-- BETLAB-LOCAL -->
## Vérification locale du 2026-12-16

Archive fournie `BETLAB_HISTORICAL_DATA_2010-2026.zip` · SHA-256 `8d0fba005f7cd4dd4af95f24703c5a75afc637e728907bdf402705afa76045c3`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | 380 / 380 |
| Résultats finaux | 380 |
| Buts | 1034 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 19760 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 19760 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 21 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `f02dd1a07dafe02b24c5e01e41891bb3a9a957523cd7c39aaaca79627d7baf76` |
| [competitions.csv](competitions.csv) | 1 | `4d0e95ed9acedfdf1684eb236cd5ca3769abd4231e1be7f8435e5c4f596829fb` |
| [football_data_details.csv](football_data_details.csv) | 380 | `8502caf2c91da9361973977ae636a746061f7f1b6acfca79d1af5f49f171961d` |
| [match_sources.csv](match_sources.csv) | 380 | `19acf7a23937fbc66cae85521dc90589e89108820e2f1485b0a483028c0830f1` |
| [matches.csv](matches.csv) | 380 | `943a8d8164b46079eee7cea2927deb3a131eb1aea23b7a93d2a65da2be875320` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 21 | `f23fb147d346c1f8344f92eae55b6c2d0619ff00e93eeee32d5f18089f7adfe3` |
| [odds.csv](odds.csv) | 19760 | `904acb3f7a83e161ef74abfdbd45d49ce868a6824d385237e687b1eee619f8aa` |
| [odds_aggregates.csv](odds_aggregates.csv) | 5320 | `b00971b114c37d9c801bf0dfa203d784ca7088f7223537da30c32706e2028446` |
| [rounds.csv](rounds.csv) | 38 | `3f2b8251cef18ef98e49c1e88b22ece496b454b720d4aef85a0fb3d5d602720d` |
| [seasons.csv](seasons.csv) | 1 | `73aa694f8ca5c00926e5761ef51b5b516fd87fa77cc981253f6545e5c46f8dd2` |
| [source_manifest.csv](source_manifest.csv) | 4 | `082ab5a27b64a763b28e81bade9b70fb890f594bd5ac61f71e65583af7cdc045` |
| [statistics.csv](statistics.csv) | 2280 | `8932f31f902d557aafef7fef714505ca9089905a97aa6768a618437432327de9` |
| [teams.csv](teams.csv) | 20 | `4a752efea7fba5a109791c81d59c5452d96df4e0f785a51a36cb601358f7135a` |
