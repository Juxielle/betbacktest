# Premier League · 2025-2026

Lot 016 vérifié le 16 décembre 2026. Du 2025-08-15 au 2026-05-24, 20 clubs, 38 journées de dix matchs. Les 380 paires ordonnées sont uniques. Les dates et les scores finaux concordent entre OpenFootball et Football-Data. Les journées proviennent du JSON OpenFootball.

| Contrôle | Nombre |
|---|---:|
| Matchs attendus, récupérés, avec résultat et avec un 1N2 complet avant clôture | 380 sur 380 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Buts à 90 minutes | 1045 |
| Mi-temps fournies séparément par Football-Data | 0 |
| Horaires UTC laissés vides après désaccord | 2 |
| Cotes individuelles conservées | 25668 |
| Avant clôture | 12897 |
| Clôture | 12771 |
| 1N2 | 18078 |
| Total 2,5 buts | 3796 |
| Handicap asiatique | 3794 |
| Cases individuelles absentes ou exclues dans les colonnes publiées | 3972 |
| Lignes agrégées, hors cotes individuelles | 5320 |
| Statistiques par paire domicile/extérieur | 2 280 |

## Utilisation et limites

Les 17 CSV ont été importés dans MySQL 8.0.46 via LOAD DATA INFILE. Le script client utilise LOCAL dans une base de transit vide par saison. Voir mysql_check.txt. Les CSV sans ligne de données signalent une liste vide. Les cellules vides représentent des valeurs inconnues ou sans objet.

Les fichiers source_manifest.csv et match_sources.csv précisent les URL, empreintes et positions. Les heures du JSON sont interprétées en heure de Londres. Les divergences avec Football-Data figurent dans time_conflicts.csv. Les mi-temps absentes du socle ouvert sont dans football_data_details.csv, indicateur missing_in_openfootball. Les stades, la possession et les hors-jeu manquent pour 380 rencontres, soit 760 paires statistiques absentes. Consulter missing_data.csv pour les marchés absents, dont BTTS et double chance.

Les codes 1, X et 2 désignent domicile, nul et extérieur. Le handicap est signé du point de vue du domicile pour les deux sélections. Les agrégats indiquent moyenne et maximum. Exclure les lignes agrégées incomplètes ou incohérentes signalées ci-dessous (2). Le nombre de bookmakers peut être inconnu.
- ENG_PL_2025_BRIGHTON_AND_HOVE_ALBION__CHELSEA_FC · asian_handicap · home · pre_closing
- ENG_PL_2025_BRIGHTON_AND_HOVE_ALBION__CHELSEA_FC · asian_handicap · away · pre_closing

Les colonnes de missing_odds.csv conservent la référence de chaque prix absent ou exclu. 2 valeurs non vides ont été écartées (prix inférieur ou égal à 1 ou handicap sans ligne). Aucune estimation. Les absences sont comptées par catégorie, sans additionner les catégories qui se recoupent.

OpenFootball et FootballCSV déclarent leurs données ouvertes. Football-Data limite l’usage à la prédiction de matchs de championnat (https://football-data.co.uk/data.php). Réserver les cotes, agrégats, statistiques, compléments et relevés d’anomalies à cette étude. Obtenir les droits avant diffusion ou intégration commerciale. collected_at date le téléchargement en UTC. Aucun published_at individuel n’est fourni. Écarter ces prix des simulations exigeant une preuve de disponibilité à un instant précis.

## Points propres à 2025-2026

Les 27 scores JSON représentés par [0, 0] correspondent à des matchs nuls sans but. Les 380 résultats et mi-temps sont confirmés dans l’archive texte OpenFootball et chez Football-Data. Pour les horaires, le contrôle compare le JSON à Football-Data. Les deux prix Bet365 du handicap avant clôture de Brighton contre Chelsea sont isolés car la ligne est absente. Football-Data signale que les prix Pinnacle peuvent être obsolètes depuis le 23 juillet 2025. Les 2 940 prix Pinnacle sont inclus à titre documentaire et à exclure des tests sensibles à la fraîcheur.

<!-- BETLAB-LOCAL -->
## Vérification locale du 2026-12-16

Archive fournie `BETLAB_HISTORICAL_DATA_2010-2026.zip` · SHA-256 `8d0fba005f7cd4dd4af95f24703c5a75afc637e728907bdf402705afa76045c3`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | 380 / 380 |
| Résultats finaux | 380 |
| Buts | 1045 |
| Matchs avec cotes 1X2 | 380 |
| Cotes nominatives | 25668 |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | 2280 / 3040 |
| Paires manquantes, possession et hors-jeu | 760 |
| Cotes sans heure de publication | 25668 |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | 0 |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
| [collection_report.csv](collection_report.csv) | 1 | `3fe6919bd41eccbdba8587b3e09ef7607313c9766dbfe5ca2c6439d11b8081a7` |
| [competitions.csv](competitions.csv) | 1 | `3275e89d19c90f9f7e3f218674e7610fb0544b835ac96daba76d0133dd0d6c36` |
| [football_data_details.csv](football_data_details.csv) | 380 | `f8e94dbd88000e0212158528767bad83b0354966e4ccb8019c5602c513d93cac` |
| [match_sources.csv](match_sources.csv) | 380 | `2a8fa195fc9f16641fc9daa597fc9b905bec2ccf942e5f932fa470e38a77d0d0` |
| [matches.csv](matches.csv) | 380 | `31e3e0c11c7ff36131e1ae9aad603e4c306cad669bc3bdddd9be5b5ecd17c8a1` |
| [matches_without_odds.csv](matches_without_odds.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [matches_without_results.csv](matches_without_results.csv) | 0 | `413e22d60f7ee328c9f61bd9c167fca23de76963142d08517ec031b5573b5a93` |
| [missing_data.csv](missing_data.csv) | 21 | `82c9a766ef3b75f7046223139101389d998bf62ca4a9aa6ee0c7ad2c040dc7ef` |
| [odds.csv](odds.csv) | 25668 | `54471a725515a085043b79017e6d2681ddd0f140158653a2e76becf94ecf671d` |
| [odds_aggregates.csv](odds_aggregates.csv) | 5320 | `f1842f2dfac478e44e884a25d46881f8475a2c18c4c5554bd562d492f9cd2cda` |
| [rounds.csv](rounds.csv) | 38 | `f2c71f34876450b92f0d8850c4870182992f625b1857ca49b2f54f7d40c93ee5` |
| [seasons.csv](seasons.csv) | 1 | `7d457f2bc17a4757e3ce364c428bdccc225841960e92b231a8878519768a5a6b` |
| [source_manifest.csv](source_manifest.csv) | 4 | `99a9f9867abd4aefe0f6b2c2abb86d1e176db5f3b437ce9a8d3082a40a408a64` |
| [statistics.csv](statistics.csv) | 2280 | `9ae31bcff8d43d4bdcdf928f402f3ec3e6f15a362677275f79cfce0f6dea7845` |
| [teams.csv](teams.csv) | 20 | `c28ce60db022910422cc508067dedec467034df9e48e91ce5e292383b0a5c56b` |
