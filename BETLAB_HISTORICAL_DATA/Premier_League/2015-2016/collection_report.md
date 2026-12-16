# Premier League · 2015-2016

Lot 006 vérifié le 16 décembre 2026. Du 2015-08-08 au 2016-05-17, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1026 |
| Mi-temps fournies séparément par Football-Data | 32 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 9117 |
| Avant clôture | 7977 |
| Clôture | 1140 |
| 1N2 | 9117 |
| Total 2,5 buts | 0 |
| Handicap asiatique | 0 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 3 |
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
| Buts | 1026 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 9117 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 9117 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 32 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `25153706b8028ca8d30a497e44633fdf74de2d7fed2f9a5a3ed9d9731b34ce43` |
| [competitions.csv](competitions.csv) | 1 | `f062d85a654d7295d3259b24f12fa322e70864773b93cae63dc24cbf67668476` |
| [football_data_details.csv](football_data_details.csv) | 380 | `59b928fed5d4851c7be0fe0dbd103e909db19dce8f07cce3a05dcafb8ecc2bdf` |
| [match_sources.csv](match_sources.csv) | 380 | `0a896fe06b6253c836fe938ac280e5233fd9856f1f6f3da28d6be94bc434b0a9` |
| [matches.csv](matches.csv) | 380 | `fdc9074fe48e5b0eba38633c9ad5688119005e6be09e074e854e029262b702c8` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 23 | `187d4ca2f0823d99929668ec0d1c513e032222d46330d07e922221761469c700` |
| [odds.csv](odds.csv) | 9117 | `5952fd07d00379ec38f4ce1a31df1d86b66458bdf1790ec2a596c23574170a50` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `d1a6138081176cd30ff2eaacb56d1cede2aeaf4b5ccde98e8fdf90b20b4a34fd` |
| [rounds.csv](rounds.csv) | 38 | `708a3e3de3bc4cdbbe5f89bf75382f240dbafa26954f8064845e10979f91f19f` |
| [seasons.csv](seasons.csv) | 1 | `b05054aa10b4fbf984eedc5d28bb833419ed694426180798aa2157ae41dfe5bc` |
| [source_manifest.csv](source_manifest.csv) | 4 | `a899f5b50e6c3ea3271cfd7d6ff701f883df2177691a51b98def8ac203cbb8fa` |
| [statistics.csv](statistics.csv) | 2280 | `02b49cc661e7cb2387fab91e98a76530d32336efdecbbcfea2ea7a79ab70a675` |
| [teams.csv](teams.csv) | 20 | `22208f6fd1d7ca6de52291e915d383e09e697354791842e3bba539b8b089ed1f` |
