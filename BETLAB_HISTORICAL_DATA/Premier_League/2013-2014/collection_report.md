# Premier League · 2013-2014

Lot 004 vérifié le 16 décembre 2026. Du 2013-08-17 au 2014-05-11, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1052 |
| Mi-temps fournies séparément par Football-Data | 27 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 10260 |
| Avant clôture | 9120 |
| Clôture | 1140 |
| 1N2 | 10260 |
| Total 2,5 buts | 0 |
| Handicap asiatique | 0 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 0 |
| Lignes agrégées, hors cotes individuelles | 2640 |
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
| Buts | 1052 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 10260 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 10260 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 27 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `d809814b1cedaa028c6f1dacdbf0e53024ceb7fc9832661a2654059ddd4a9b36` |
| [competitions.csv](competitions.csv) | 1 | `b60adb312e7b464aa9d7357adb1b4d59e3e71d14b704dfd9ef97658c127eb00b` |
| [football_data_details.csv](football_data_details.csv) | 380 | `0ab43671d3809eacefe16391c9c7b4c9bf9af69f660dd658c5d55b4393ade2e4` |
| [match_sources.csv](match_sources.csv) | 380 | `5777a4cb474bda43a206092ce13e28aae919e782c2c053b5aa49341a27d03275` |
| [matches.csv](matches.csv) | 380 | `539345fa604f51a694b1b128b9144fc38c2f265b254a9b598e9d28ce6434e22d` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 23 | `a65c17bfd7074c4bcc17d61a4b6fa4c90f00556eb1f486182d20b8ccf98b79f9` |
| [odds.csv](odds.csv) | 10260 | `e45d6ca6751dc5d88754f71c7cf0fa4c98b82a82ce0e8e5f276f60a73e8429fb` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2640 | `7f263c2801f4fec2710753947e5760cad192c0fe2875b1a8ed8c4522a0d8c234` |
| [rounds.csv](rounds.csv) | 38 | `44eb1f84a1e63a674467ff8995c6f6731cdd54368e8e701c591cf255c4a38714` |
| [seasons.csv](seasons.csv) | 1 | `a495fa138c534b0451b0f9d9f961c7698eac6ee1cb45d35ceb5bb775247d9369` |
| [source_manifest.csv](source_manifest.csv) | 4 | `443c63d7447ae1b7997bccfaea5ad0607d2f1af40dcd25460ea41304511667dc` |
| [statistics.csv](statistics.csv) | 2280 | `029a36b209f2fcd5510fab1345bcc7ef3c553ec75ea94966da52e130cd3ba911` |
| [teams.csv](teams.csv) | 20 | `53fb03304026e231329ced592092a5a6c79b142ba7425808ce9bd50007c75fb7` |
