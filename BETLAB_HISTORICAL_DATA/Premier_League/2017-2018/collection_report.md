# Premier League · 2017-2018

Lot 008 vérifié le 16 décembre 2026. Du 2017-08-11 au 2018-05-13, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. FootballCSV confirme aussi les dates, journées et scores.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1018 |
| Mi-temps fournies séparément par Football-Data | 32 |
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
| Buts | 1018 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 9120 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 9120 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 32 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `e760414facbaaf8145676224bea0c852c51603d9aa323b7d5553c2cbb605e077` |
| [competitions.csv](competitions.csv) | 1 | `6ac8bcceaf4cbaa4f969d096d08aefbbc4ef739c6ad2d1927818421ef3f275fb` |
| [football_data_details.csv](football_data_details.csv) | 380 | `e72abe5db514a1974a6ca745af5357141574eb180c4110240979763882c248ad` |
| [match_sources.csv](match_sources.csv) | 380 | `b38641d72ba14698a14bfdb038e7f1d060e9cf1788bf2fd02428e106c891f0f8` |
| [matches.csv](matches.csv) | 380 | `3047f751163a190e0cfcd4cd854e7095bab0000f373cd126c35da015b95f6ec6` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 23 | `f709e6878c7032e764d1d0cb7cda298dbcd6abf6b95f4b9c6990d776264ee434` |
| [odds.csv](odds.csv) | 9120 | `fc6a8a69962a3a1a5004cd96d51bb04286b19afd51beedc9918c62e593d0718f` |
| [odds_aggregates.csv](odds_aggregates.csv) | 2660 | `0c930c69ab3fd51ef38fe435dd0fda997ddd968ab918966c2e8a2ca60fd2146e` |
| [rounds.csv](rounds.csv) | 38 | `313aaf8d4dc8ee0ac2cd31bf2f6a0fad8e15e4d669a9c27c06f893be43008326` |
| [seasons.csv](seasons.csv) | 1 | `90b488caf3788d9c6f01bd27bfb2e2a690056ba19d7799a8fa74ed48726f1ad2` |
| [source_manifest.csv](source_manifest.csv) | 4 | `407aab6193b6cae545ae0f3c87d2e679e24e4ca776e241a74afa8ca4436b654b` |
| [statistics.csv](statistics.csv) | 2280 | `4563f703ed6917b8e0779810e56b2b280fd9d2a7169673316d15656cb445f53a` |
| [teams.csv](teams.csv) | 20 | `63d51341e8b0bd082d1e9d4ecc6cc0bab4715ac67df32f730cf26cce3c7da4f3` |
