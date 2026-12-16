# Premier League · 2024-2025

Lot 015 vérifié le 16 décembre 2026. Du 2024-08-16 au 2025-05-25, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. Les journées proviennent du JSON OpenFootball.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1115 |
| Mi-temps fournies séparément par Football-Data | 16 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 23640 |
| Avant clôture | 11802 |
| Clôture | 11838 |
| 1N2 | 14538 |
| Total 2,5 buts | 4542 |
| Handicap asiatique | 4560 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 1440 |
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
| Buts | 1115 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 23640 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 23640 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 16 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `59016fb88056268be9a21e9d9f8108b35f924eb4b482a0bc4546f4b3b11cfa94` |
| [competitions.csv](competitions.csv) | 1 | `59f4522166410616794485c03fb1c7d73dce585ec52f8fdeb9e4e6038c38e50f` |
| [football_data_details.csv](football_data_details.csv) | 380 | `1fa26fbcf74e129194a15dd1cdf59a6acf236667931790e0c99ec263ea409329` |
| [match_sources.csv](match_sources.csv) | 380 | `6eb564247e7d7eabd7eaa4a96e59de6a3495135dbc83fbb468f0018db90a8b71` |
| [matches.csv](matches.csv) | 380 | `c5631d68c97f6d4bc1919e7118510d6bf6aa94cb7085710d375c113b93cf566d` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 21 | `c1d28c8b9839d41d2dfe6f35389fd23e3e5fb16a8569e1029ebfc923ada03329` |
| [odds.csv](odds.csv) | 23640 | `e0d1eae6996daa1e21ca2c76214c10fdc86e01eda18f217034510f4c3a37ee77` |
| [odds_aggregates.csv](odds_aggregates.csv) | 5320 | `6f68fe5b1a03f9049948fa7991087602743e0b634818b80866971ab1d375f77b` |
| [rounds.csv](rounds.csv) | 38 | `7c5b9ebecfc4674680013e456054e8ee310f6d44f9691e3970262620405d969e` |
| [seasons.csv](seasons.csv) | 1 | `8a536296987467e2ecae72a2767fc91c5afc4e84f96d4ce945891ad0d06ffa9d` |
| [source_manifest.csv](source_manifest.csv) | 3 | `3cac57c5300f83fb027fa679cd3e4ff5353abfe207ffa1e4dc31c0a201f83819` |
| [statistics.csv](statistics.csv) | 2280 | `eea7663f81842450e3af8b632c13518bd725e127ce2c27cc231bb0af91514295` |
| [teams.csv](teams.csv) | 20 | `10ee3938e3b80e97428bc0851efec26d127aea2d9daff3bf234ec5f1339eaa3d` |
