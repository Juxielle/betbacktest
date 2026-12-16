# BETLAB · Premier League 2010-2011 à 2025-2026

Le 16 décembre 2026, 16 saisons vérifiées, 41 clubs, 6 080 résultats, 237 093 cotes individuelles dont 81 378 de clôture. Aucun match absent, sans résultat ou sans 1N2 complet avant clôture. Les fichiers originaux des lots 01 à 03 sont inchangés.

## Lots 04 à 16

4 940 rencontres, 201 759 cotes dont 80 238 de clôture, 29 640 paires de statistiques. Les 7 621 cases de prix absentes ou exclues comptent uniquement les colonnes individuelles définies par chaque source saisonnière. Parmi elles, 7 617 sont vides, deux ont un prix nul et deux n’ont pas de ligne de handicap. Les mi-temps supplémentaires figurent à part dans football_data_details.csv. Sept heures UTC restent inconnues. Chaque rapport détaille les autres champs absents.

| Saison | Matchs | Résultats | Avec 1N2 | Manquants | Cotes | Prix absents ou exclus | MT à part | Heures absentes | Clôture |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2010-2011 | 380 | 380 | 380 | 0 | 11400 | 0 | 25 | 0 | 0 |
| 2011-2012 | 380 | 380 | 380 | 0 | 11400 | 0 | 27 | 0 | 0 |
| 2012-2013 | 380 | 380 | 380 | 0 | 12534 | 6 | 35 | 0 | 1140 |
| 2013-2014 | 380 | 380 | 380 | 0 | 10260 | 0 | 27 | 0 | 1140 |
| 2014-2015 | 380 | 380 | 380 | 0 | 9237 | 1023 | 31 | 0 | 1140 |
| 2015-2016 | 380 | 380 | 380 | 0 | 9117 | 3 | 32 | 0 | 1140 |
| 2016-2017 | 380 | 380 | 380 | 0 | 9120 | 0 | 27 | 0 | 1140 |
| 2017-2018 | 380 | 380 | 380 | 0 | 9120 | 0 | 32 | 0 | 1140 |
| 2018-2019 | 380 | 380 | 380 | 0 | 7980 | 0 | 22 | 0 | 1140 |
| 2019-2020 | 380 | 380 | 380 | 0 | 19760 | 0 | 21 | 0 | 9880 |
| 2020-2021 | 380 | 380 | 380 | 0 | 19760 | 0 | 30 | 1 | 9880 |
| 2021-2022 | 380 | 380 | 380 | 0 | 19745 | 15 | 22 | 0 | 9867 |
| 2022-2023 | 380 | 380 | 380 | 0 | 19756 | 4 | 23 | 3 | 9878 |
| 2023-2024 | 380 | 380 | 380 | 0 | 18596 | 1164 | 11 | 1 | 9284 |
| 2024-2025 | 380 | 380 | 380 | 0 | 23640 | 1440 | 16 | 0 | 11838 |
| 2025-2026 | 380 | 380 | 380 | 0 | 25668 | 3972 | 0 | 2 | 12771 |

Les 13 nouveaux imports MySQL 8.0.46 ont été vérifiés dans des bases de transit séparées. Les cotes Pinnacle 2025-2026 peuvent être obsolètes. Écarter ces 2 940 prix pour les analyses sensibles à la fraîcheur. Les droits commerciaux des données Football-Data restent à établir et les horodatages individuels de publication sont inconnus.

## Reprise du programme général

Dernier lot vérifié, Premier League 2025-2026. Aucun lot en cours. Prochaine saison selon l’ordre initial, Ligue 1 française 2010-2011.

| Compétition | À traiter |
|---|---|
| Ligue 1, Bundesliga, Serie A, La Liga | 2010-2011 à 2025-2026 |
| Champions League, Europa League | 2010-2011 à 2025-2026, qualifications comprises si disponibles |
| CAN | 2010, 2012, 2013, 2015, 2017, 2019, 2021, 2023, 2025 |
| Gabon, Égypte, Maroc, Tunisie, Afrique du Sud | 2010 à 2026. Calendriers locaux et éventuelles interruptions à vérifier avant de désigner les saisons manquantes |
| Libertadores | 2010 à 2026 |
| Mondial | 2010, 2014, 2018, 2022, 2026 |
| Euro | 2012, 2016, 2020, 2024 |

## Reprise sans doublons

1. Vérifier SHA256SUMS depuis la racine. Consulter progress.csv et SOURCES.md. Travailler sur une nouvelle version du dossier. Garder le ZIP précédent.
2. Récupérer calendriers et résultats ouverts. Contrôler les dates, journées, reports et scores avec une deuxième source. Ne pas transformer une saison non traitée en saison sans matchs.
3. Réutiliser les identifiants des clubs après contrôle des alias. En championnat aller-retour, identifier chaque match par saison et paire ordonnée des clubs. Pour les coupes ajouter le tour et la manche ou un identifiant externe. Ne pas utiliser la date seule.
4. Comparer les nouvelles lignes aux données existantes. Compléter uniquement les champs vides. Isoler les conflits. Clé des statistiques par match et catégorie. Clé des cotes par match, source, bookmaker, marché, sélection, ligne, type et instant d’origine s’il existe. Ne pas multiplier les prix lors d’un nouveau téléchargement.
5. Vérifier l’import MySQL, les volumes, les relations, les absences et les droits. Actualiser les deux rapports, le registre et les empreintes. Tester le ZIP avant livraison.

## Lecture de la base

Football uniquement. Les CSV sont en UTF-8 avec virgule, dates ISO, heures UTC et valeurs absentes vides. Les lignes de match_sources.csv relient chaque identifiant à l’index JSON (base 0) et à la ligne CSV quand elle existe (en-tête en ligne 1). Les identifiants internes sont textuels. Pour Laravel, importer dans des tables de transit, puis fusionner les référentiels par identifiant. La table matches contient les buts à 90 minutes. Comparer les deux scores pour obtenir 1, X ou 2.

Pour un usage limité au socle ouvert, retenir competitions, seasons, rounds, teams, matches et match_sources. Les tables Football-Data et leurs limites sont décrites dans le rapport de saison. La date collected_at indique le téléchargement de l’archive en UTC. published_at reste vide. La ligne du handicap correspond au domicile. Aucune cote n’a été estimée.
