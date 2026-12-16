# Premier League · 2020-2021

Lot 011 vérifié le 16 décembre 2026. Du 2020-09-12 au 2021-05-23, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1024 |
| Mi-temps fournies séparément par Football-Data | 30 |
| Horaires UTC laissés vides après désaccord | 1 |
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
| Buts | 1024 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 19760 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 19760 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 30 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `7b1f1c7c3a8dfe5b0a0495248e81d5c7b786ef39f94a604b739339693fd2291e` |
| [competitions.csv](competitions.csv) | 1 | `5e241b2b23f50f84e25b853a90bf5ad59069aaf6c02dd0ec94cb94dce66b27e9` |
| [football_data_details.csv](football_data_details.csv) | 380 | `9c4306ce56ef70e28fd8548d55bb612d362c7f53bc2fd1fd3a11e717228e7f46` |
| [match_sources.csv](match_sources.csv) | 380 | `b2c7ccaee07101e952c87d606892de47a4fc59f2964165769424c204d1e0e29c` |
| [matches.csv](matches.csv) | 380 | `b917d0041d6d2225f319a50a35f8c78a52f037e1870f6ab0b8753de45ed4d77b` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 21 | `35c9b22615981ffbbffa650954e99c933a168e080a2c7733e1b42a9cbe302f6c` |
| [odds.csv](odds.csv) | 19760 | `9eff9b9d7e73597afa73758e7bf955e1ddab96c61923c203bd6e32c2ba4ba8ea` |
| [odds_aggregates.csv](odds_aggregates.csv) | 5320 | `51bbe0064777c6f5804498177f79e3c3b463248940b0f251555da8200f72cbcb` |
| [rounds.csv](rounds.csv) | 38 | `19ad4094a1f34ce62b45922da04ccb6f07c570fe33b0ae83320e24903a8e065e` |
| [seasons.csv](seasons.csv) | 1 | `ff9997776c9cfffb02f0fc8f23408d991b784898056e2a986f09f3b367f06c5e` |
| [source_manifest.csv](source_manifest.csv) | 4 | `00e45edd958c0cd0e6f2562f4687ca8604a56e88852737b3e46a9bc4bb8c8df3` |
| [statistics.csv](statistics.csv) | 2280 | `b0957d421a77ff4999bfa4a8132ecfea3fd804525e0327e7139d87c9e8f61ea8` |
| [teams.csv](teams.csv) | 20 | `ec3dcf65e55c89e08303a91b5fba968cc101c57872e6c675993fcab9dbd11025` |
