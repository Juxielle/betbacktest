# Premier League · 2021-2022

Lot 012 vérifié le 16 décembre 2026. Du 2021-08-13 au 2022-05-22, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. Les journées proviennent du JSON OpenFootball.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1071 |
| Mi-temps fournies séparément par Football-Data | 22 |
| Horaires UTC laissés vides après désaccord | 0 |
| Cotes individuelles conservées | 19745 |
| Avant clôture | 9878 |
| Clôture | 9867 |
| 1N2 | 13671 |
| Total 2,5 buts | 3036 |
| Handicap asiatique | 3038 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 15 |
| Lignes agrégées, hors cotes individuelles | 5320 |
| Statistiques par paire domicile/extérieur | 2 280 |

## Utilisation et limites

Les 17 CSV ont été importés dans MySQL 8.0.46 via LOAD DATA INFILE. Le script client utilise LOCAL dans une base de transit vide par saison. Voir mysql_check.txt. Les CSV sans ligne de données signalent une liste vide. Les cellules vides représentent des valeurs inconnues ou sans objet.

Les fichiers source_manifest.csv et match_sources.csv précisent les URL, empreintes et positions. Les heures du JSON sont interprétées en heure de Londres. Les divergences avec Football-Data figurent dans time_conflicts.csv. Les mi-temps absentes du socle ouvert sont dans football_data_details.csv, indicateur missing_in_openfootball. Les stades, la possession et les hors-jeu manquent pour 380 rencontres, soit 760 paires statistiques absentes. Consulter missing_data.csv pour les marchés absents, dont BTTS et double chance.

Les codes 1, X et 2 désignent domicile, nul et extérieur. Le handicap est signé du point de vue du domicile pour les deux sélections. Les agrégats indiquent moyenne et maximum. Exclure les lignes agrégées incomplètes ou incohérentes signalées ci-dessous (0). Le nombre de bookmakers peut être inconnu.


Les colonnes de missing_odds.csv conservent la référence de chaque prix absent ou exclu. 2 valeurs non vides ont été écartées (prix inférieur ou égal à 1 ou handicap sans ligne). Aucune estimation. Les absences sont comptées par catégorie, sans additionner les catégories qui se recoupent.

OpenFootball et FootballCSV déclarent leurs données ouvertes. Football-Data limite l’usage à la prédiction de matchs de championnat (https://football-data.co.uk/data.php). Réserver les cotes, agrégats, statistiques, compléments et relevés d’anomalies à cette étude. Obtenir les droits avant diffusion ou intégration commerciale. collected_at date le téléchargement en UTC. Aucun published_at individuel n’est fourni. Écarter ces prix des simulations exigeant une preuve de disponibilité à un instant précis.

<!-- BETLAB-LOCAL -->
## Vérification locale du 2026-12-16

Archive fournie `BETLAB_HISTORICAL_DATA_2010-2026.zip` · SHA-256 `8d0fba005f7cd4dd4af95f24703c5a75afc637e728907bdf402705afa76045c3`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | 380 / 380 |
| Résultats finaux | 380 |
| Buts | 1071 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 19745 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 19745 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 22 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `ad45fbf88b8a12b9d4d45f1c018a0ba8401e5eb5b25cc6f1e4aac166a5afee11` |
| [competitions.csv](competitions.csv) | 1 | `d1a2a9edccd7061f0961324bba583ac72969c918260e97b5628b1289414df10b` |
| [football_data_details.csv](football_data_details.csv) | 380 | `cd1eb0899d53067f161f5f5e2d713a9674b9ecc0b3ce8b3be46dcfd5643e820d` |
| [match_sources.csv](match_sources.csv) | 380 | `80ead8ede53458b176b78a864475e9d8c51e7139c3f2e860a54f69e2e928d82f` |
| [matches.csv](matches.csv) | 380 | `c587650f6fba8964c2cadf55cf70fc80cb835c4c5ef608283a39061bb8dbcb9e` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 21 | `801925434f7fcaa7bd4ed1c5b4d875cf90242a6e29524fe137ac90929f98305d` |
| [odds.csv](odds.csv) | 19745 | `700c23867c88d1299df4f04a10057b8f5bb0d4ba5eac41dfdef35170f7fde1a3` |
| [odds_aggregates.csv](odds_aggregates.csv) | 5320 | `49bf7eb09dff991aa52e2ac3a50da0278729287a4849366a70c23477de853d35` |
| [rounds.csv](rounds.csv) | 38 | `6dc22ff70c8fc28338ae1ac1bac58449a48c29f0467caf368885b5fed22374bb` |
| [seasons.csv](seasons.csv) | 1 | `43d439787369ff5fa90c49946def47ace680b03704b47e948c1c023968551132` |
| [source_manifest.csv](source_manifest.csv) | 3 | `66b3316d5f9ab485be9e4fb2f1be50bd41cf970c60b5b15f160cfa57744138cf` |
| [statistics.csv](statistics.csv) | 2280 | `d5fe1f6790b69951c9f99c93c3d9c502cf87830bc51c7acd69c1eef42ce6154b` |
| [teams.csv](teams.csv) | 20 | `076f911e6fb597f30f1f44ed726b7a3cbeb6a395de3e69c96b4f700242e05c3d` |
