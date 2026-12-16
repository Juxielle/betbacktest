# Premier League · 2022-2023

Lot 013 vérifié le 16 décembre 2026. Du 2022-08-05 au 2023-05-28, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. Les journées proviennent du JSON OpenFootball.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1084 |
| Mi-temps fournies séparément par Football-Data | 23 |
| Horaires UTC laissés vides après désaccord | 3 |
| Cotes individuelles conservées | 19756 |
| Avant clôture | 9878 |
| Clôture | 9878 |
| 1N2 | 13680 |
| Total 2,5 buts | 3036 |
| Handicap asiatique | 3040 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 4 |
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
| Buts | 1084 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 19756 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 19756 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 23 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `6d5679d08943decb9adaaccb35f960410bcdb08f76f3328eba0662975f2ddfa9` |
| [competitions.csv](competitions.csv) | 1 | `8603656ca2f778d2b31bc7e35c86f461c03e02f53b9dcfbeecce9b6d89528d26` |
| [football_data_details.csv](football_data_details.csv) | 380 | `66748176a4f552acffcd7de4c115c9660e7b7d0d241e6834ab56fe86a9a6ed25` |
| [match_sources.csv](match_sources.csv) | 380 | `bcc76a93def8c7d3ed18634cc40626d8437055fdceb67285179ab860fb6c7bc5` |
| [matches.csv](matches.csv) | 380 | `6a0ab568fe9aa72d5aaaf09e059e182f167e37ab6b1f26d35db186810c5f8eb7` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 21 | `7cd8816c5e4afc00f52bb89288eb65af6a0951cb371c37993fc35fecd17222d2` |
| [odds.csv](odds.csv) | 19756 | `b834c1553eb3a4e70c04475026f00076168573e35d1bf39505d8df65859f647a` |
| [odds_aggregates.csv](odds_aggregates.csv) | 5320 | `a5e12ca862d106fd64278ba69142d6ae57f6c5d51b785e920754fe4baac2852e` |
| [rounds.csv](rounds.csv) | 38 | `58eb0eba6e13798a56326254220ff982a970726e155396fbaa086be0c32c21d6` |
| [seasons.csv](seasons.csv) | 1 | `685430a724c7ac010011d11388bd046955ae65d0f2290dfd9448ded3b8b6c645` |
| [source_manifest.csv](source_manifest.csv) | 3 | `69bc2622afaeb4e3545e8305da4184970215727849c657acfee2493c4efa2a51` |
| [statistics.csv](statistics.csv) | 2280 | `80dade94776fa61322e998bcf414c947bba8b48b750b2c70004c26c1ab9e142a` |
| [teams.csv](teams.csv) | 20 | `a9be3ebfe8359eda541ac093f827399825b5191e8739a980236b81da4da1b636` |
