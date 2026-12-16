# Premier League · 2023-2024

Lot 014 vérifié le 16 décembre 2026. Du 2023-08-11 au 2024-05-19, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. Les journées proviennent du JSON OpenFootball.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1246 |
| Mi-temps fournies séparément par Football-Data | 11 |
| Horaires UTC laissés vides après désaccord | 1 |
| Cotes individuelles conservées | 18596 |
| Avant clôture | 9312 |
| Clôture | 9284 |
| 1N2 | 12546 |
| Total 2,5 buts | 3010 |
| Handicap asiatique | 3040 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 1164 |
| Lignes agrégées, hors cotes individuelles | 5320 |
| Statistiques par paire domicile/extérieur | 2 280 |

## Utilisation et limites

Les 17 CSV ont été importés dans MySQL 8.0.46 via LOAD DATA INFILE. Le script client utilise LOCAL dans une base de transit vide par saison. Voir mysql_check.txt. Les CSV sans ligne de données signalent une liste vide. Les cellules vides représentent des valeurs inconnues ou sans objet.

Les fichiers source_manifest.csv et match_sources.csv précisent les URL, empreintes et positions. Les heures du JSON sont interprétées en heure de Londres. Les divergences avec Football-Data figurent dans time_conflicts.csv. Les mi-temps absentes du socle ouvert sont dans football_data_details.csv, indicateur missing_in_openfootball. Les stades, la possession et les hors-jeu manquent pour 380 rencontres, soit 760 paires statistiques absentes. Consulter missing_data.csv pour les marchés absents, dont BTTS et double chance.

Les codes 1, X et 2 désignent domicile, nul et extérieur. Le handicap est signé du point de vue du domicile pour les deux sélections. Les agrégats indiquent moyenne et maximum. Exclure les lignes agrégées incomplètes ou incohérentes signalées ci-dessous (2). Le nombre de bookmakers peut être inconnu.
- ENG_PL_2023_BURNLEY_FC__MANCHESTER_CITY · asian_handicap · home · closing
- ENG_PL_2023_BURNLEY_FC__MANCHESTER_CITY · asian_handicap · away · closing

Les colonnes de missing_odds.csv conservent la référence de chaque prix absent ou exclu. 0 valeurs non vides ont été écartées (prix inférieur ou égal à 1 ou handicap sans ligne). Aucune estimation. Les absences sont comptées par catégorie, sans additionner les catégories qui se recoupent.

OpenFootball et FootballCSV déclarent leurs données ouvertes. Football-Data limite l’usage à la prédiction de matchs de championnat (https://football-data.co.uk/data.php). Réserver les cotes, agrégats, statistiques, compléments et relevés d’anomalies à cette étude. Obtenir les droits avant diffusion ou intégration commerciale. collected_at date le téléchargement en UTC. Aucun published_at individuel n’est fourni. Écarter ces prix des simulations exigeant une preuve de disponibilité à un instant précis.

<!-- BETLAB-LOCAL -->
## Vérification locale du 2026-12-16

Archive fournie `BETLAB_HISTORICAL_DATA_2010-2026.zip` · SHA-256 `8d0fba005f7cd4dd4af95f24703c5a75afc637e728907bdf402705afa76045c3`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | 380 / 380 |
| Résultats finaux | 380 |
| Buts | 1246 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 18596 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 18596 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 11 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `2c79706ed1ab8b96c92e85af3869768158561c51e0ccc5d8df35e5000c413dbe` |
| [competitions.csv](competitions.csv) | 1 | `cb8f341db8c8c23c49a1370d5365f4cfae5bb850c593354db02013f67e649240` |
| [football_data_details.csv](football_data_details.csv) | 380 | `a9c697f9e6825e3a49920a84635b63551c03cb2acde6fae35d95e1ee039807db` |
| [match_sources.csv](match_sources.csv) | 380 | `a67b93f251c41019d41baab21ea09f01aaf52bb95332d7681dc3868270cca4e6` |
| [matches.csv](matches.csv) | 380 | `dc7924adc9934ac6c310dbbdbc6b1112efb04f654e5b0f54ed97aca61c46ed8c` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 21 | `5a87dd073259d4ff473cc49198d91235823b9632768193d4fed4e36a1bd7932a` |
| [odds.csv](odds.csv) | 18596 | `5a816021541b646a6076ffd8f77d28340e6e4b80435815446e47fa046e6c78ef` |
| [odds_aggregates.csv](odds_aggregates.csv) | 5320 | `6bc373af28e36b92d59e995ced35be144345e98c48602ebd83bbc13a71b669d7` |
| [rounds.csv](rounds.csv) | 38 | `0687c263188830b43d6d6654dbbfc69a0d551fcc655cb71a3acdfe2a060d6568` |
| [seasons.csv](seasons.csv) | 1 | `6454a0446248d011db3bda7b6b7e4efacda5ca0a3c7fc772a8728e7ab2505af5` |
| [source_manifest.csv](source_manifest.csv) | 3 | `b7f83f5160d6921f5651219572126a4a64f6d3359f75399c11712b583c90b272` |
| [statistics.csv](statistics.csv) | 2280 | `1f6dbc6349a8f5af6371f2b3ed3f990d3a17b8c956bf5ef3ccb12bf230cb03dc` |
| [teams.csv](teams.csv) | 20 | `d280a87fdc5620500d72c3ca1baecc5976c615bf9fcd1c47a2bfebc26fa719de` |
