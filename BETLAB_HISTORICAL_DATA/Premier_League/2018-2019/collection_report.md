# Premier League · 2018-2019

Lot 009 vérifié le 16 décembre 2026. Du 2018-08-10 au 2019-05-12, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1072 |
| Mi-temps fournies séparément par Football-Data | 22 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 7980 |
| Avant clôture | 6840 |
| Clôture | 1140 |
| 1N2 | 7980 |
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
| Buts | 1072 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 7980 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 7980 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 22 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `be64f80c1eb4011e1b0172e93767743b2ef57b879ec301d567a816a8906f9517` |
| [competitions.csv](competitions.csv) | 1 | `d78b33d7e77cc431038c8e617ef8f582dc5378b7b9135ad9ac6efbf77d45f06f` |
| [football_data_details.csv](football_data_details.csv) | 380 | `c4a67e438d7f5655631ad1eea1eab051b60d24e4e40e0c2a14259262a2db99d5` |
| [match_sources.csv](match_sources.csv) | 380 | `4453ccbf2be9de3bb7739b94ee8abcb0b782ca304386563c54f994dd2760079c` |
| [matches.csv](matches.csv) | 380 | `d7dd3f4ffc9c3302d4d125524f2d336c7f46be60036a454778bd8ad6d3778a70` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 23 | `26d61ea0d9acc2fb512928979744062aa7b35624b0d2c143348aa1bd7a4576b9` |
| [odds.csv](odds.csv) | 7980 | `041493ece0c093c6533b4858fc3cf2a41be90c9e8737b68c005c938a1c4baeb2` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `abff8eb1ba214fd938e8fc784fde0034cf618df1ed68fe35e4ec58208ee042d2` |
| [rounds.csv](rounds.csv) | 38 | `ceec58fee219c9413e22272ddc11a568b0090c179059855894dad69fc97ea621` |
| [seasons.csv](seasons.csv) | 1 | `b2d75bdd7b596148e698e6ea880d01c6caac42341c6e0a2f870d1ca6600e655c` |
| [source_manifest.csv](source_manifest.csv) | 4 | `5d20a16c88a0854f4dd59745bf655136f13d4d3d9d0f86eacc73ef0012701019` |
| [statistics.csv](statistics.csv) | 2280 | `13d0256ec60100f0f33e9c18e94ab7c670c011affb638af1cd93d9c60dcf03e6` |
| [teams.csv](teams.csv) | 20 | `600a80af34e2eb322dbf59d2180896efb481c9e19cfaf6631fc4fede3ccd5e48` |
