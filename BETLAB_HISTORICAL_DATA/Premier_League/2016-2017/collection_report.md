# Premier League · 2016-2017

Lot 007 vérifié le 16 décembre 2026. Du 2016-08-13 au 2017-05-21, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1064 |
| Mi-temps fournies séparément par Football-Data | 27 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 9120 |
| Avant clôture | 7980 |
| Clôture | 1140 |
| 1N2 | 9120 |
| Total 2,5 buts | 0 |
| Handicap asiatique | 0 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 0 |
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
| Buts | 1064 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 9120 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 9120 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 27 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `0269f4adbfba8bb662a31a04b32e081dd0fe0d3b4283f833ecaa4766a40b81a9` |
| [competitions.csv](competitions.csv) | 1 | `27bf023876cfb2f79703050684d3d1b776c7b5fbb0f92c5bb3f5c8844a0b69bb` |
| [football_data_details.csv](football_data_details.csv) | 380 | `dac843c04860c1c57962e1ee48253f8693d1dd1d998e65da52fdf98a5ad56aa2` |
| [match_sources.csv](match_sources.csv) | 380 | `84a7cdbfb4bf3c2ed918a0471fca542d6f4073271c752211267acf5f3d9f67f4` |
| [matches.csv](matches.csv) | 380 | `cfdb76e8123a81dc6aa3ae6a02625df1930e410ef817a5aab8a7b8272b3dc34f` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 23 | `9c837b0fe4f4f48a8ff7e272818a3a2bb6316a90c6d6d53159386b1075d4f3d6` |
| [odds.csv](odds.csv) | 9120 | `afe177b44570578d8bc58b2197f5f3ae1cbfc44bfeac26d2377ed3756314b8df` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `eb11bd5b3fe6fd44d0507c359c5963d820770103e5bea65800ea3cd693bcb846` |
| [rounds.csv](rounds.csv) | 38 | `2a73ba5e05068ab803e89f55a8e92afb8cfd1eca4c69df1d472fd21df674807a` |
| [seasons.csv](seasons.csv) | 1 | `57680d28a1bf679549afcf273e9cf92e22d7770667695f6a8c8ccf58279e9351` |
| [source_manifest.csv](source_manifest.csv) | 4 | `bbed742f58ab03dca36be52a3b31a77d9a511dc886d638e9c8e5eed33eea7881` |
| [statistics.csv](statistics.csv) | 2280 | `d3e0c12299dd4b4f0814b5e5b10e2043d70002ff0dd59fc0e0359ac564e3454e` |
| [teams.csv](teams.csv) | 20 | `1cb786779070b30c5e4047fa1b09aff477168e3c80f9eb373f5613a6a33319b1` |
