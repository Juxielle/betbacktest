# Premier League · 2014-2015

Lot 005 vérifié le 16 décembre 2026. Du 2014-08-16 au 2015-05-24, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 975 |
| Mi-temps fournies séparément par Football-Data | 31 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 9237 |
| Avant clôture | 8097 |
| Clôture | 1140 |
| 1N2 | 9237 |
| Total 2,5 buts | 0 |
| Handicap asiatique | 0 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 1023 |
| Lignes agrégées, hors cotes individuelles | 2660 |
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
| Buts | 975 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 9237 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 9237 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 31 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `5ff76f4a4ccff29c48ccf85535bb749446f828a9edcfd8cc1abe981ce6cae344` |
| [competitions.csv](competitions.csv) | 1 | `0056df9b8580f750f631a34b268e33da791d050fd22a728d1ce9c4907f35f1c6` |
| [football_data_details.csv](football_data_details.csv) | 380 | `3be9a8d4748ba462cdf0d616026533079f34b416eef895fa8aaf38ae4ee1bcba` |
| [match_sources.csv](match_sources.csv) | 380 | `5cf657e518002111abe41dd4be3c7df8f31c285c492486c7653f48a805cc68bd` |
| [matches.csv](matches.csv) | 380 | `1f09dc66e76c4b31474915dfc1badbc4d4eddcefcc2884fc0829797ba9c07ad0` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 23 | `f05f488fbfd6a3734f8ff8977052ad090f866f847bc6747c6992c3efa5d3368b` |
| [odds.csv](odds.csv) | 9237 | `d0e4640713acc9c7c1eb16ab9e0466c74e4147784c136228c8c122508b6e0a3e` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `16eb93c1c48a829dd84a6205c050e89e330baefbb5c2b615d5430c1768b2c7fc` |
| [rounds.csv](rounds.csv) | 38 | `cedf11d365ee0302e579f571d6a45d3d488d6b9276387d0a6e42b9721f14e48c` |
| [seasons.csv](seasons.csv) | 1 | `c168144ff2b429dfacfa135bb17430fa89581b16573a738a9a49565ec77fb225` |
| [source_manifest.csv](source_manifest.csv) | 4 | `e9ad63c66489bb10e635d792eae9149540b3594cfc1bfbfb7b5d95c4ea1afac7` |
| [statistics.csv](statistics.csv) | 2280 | `a3203e17042c5c4262004bfde13346add64b7395a6df177610d734af42ff9678` |
| [teams.csv](teams.csv) | 20 | `bbdae138c07ffe6e7d196343ceee3dd1cff5a08daf019468c0d01ceb52295cf8` |
