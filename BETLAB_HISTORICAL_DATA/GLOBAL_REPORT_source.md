# BETLAB · Suivi au 16 décembre 2026

**Dernier lot vérifié — Premier League 2012-2013.** 380 résultats sur 380, 38 journées, 380 matchs avec cotes 1N2. Aucun match manquant dans cette saison. Enrichissement partiel et droits commerciaux des cotes non établis. Aucun autre lot en cours.

**Prochain lot — Premier League 2013-2014, dès la journée 1.** Reprendre dans Premier_League/2013-2014. La présente archive est un point de reprise et couvre trois saisons.

| Premier League | Matchs | Résultats | Avec cotes 1N2 | Cotes individuelles | Mi-temps en complément |
|---|---:|---:|---:|---:|---:|
| 2010-2011 | 380 | 380 | 380 | 11 400 | 25 |
| 2011-2012 | 380 | 380 | 380 | 11 400 | 27 |
| 2012-2013 | 380 | 380 | 380 | 12 534 | 35 |
| Total | 1 140 | 1 140 | 1 140 | 35 334 | 87 |

Chaque dossier possède son propre script MySQL. Utiliser une base de transit vide par saison. Les 25 clubs ont chacun un identifiant stable. Le lot 03 comprend 1 140 prix de clôture Pinnacle en plus des prix avant clôture. Six prix avant clôture manquent sur deux rencontres. Les heures de publication des cotes restent inconnues.

| Compétition | À traiter |
|---|---|
| Premier League | 2013-2014 à 2025-2026 |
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

Football uniquement. Les CSV sont en UTF-8 avec virgule, dates ISO, heures UTC et valeurs absentes vides. Les lignes de match_sources.csv relient chaque identifiant à l’index JSON (base 0) et à la ligne CSV (en-tête en ligne 1). Les identifiants internes sont textuels. Pour Laravel, importer dans des tables de transit, puis fusionner les référentiels par identifiant. La table matches contient les buts à 90 minutes. Comparer les deux scores pour obtenir 1, X ou 2.

Pour un usage limité au socle ouvert, retenir competitions, seasons, rounds, teams, matches et match_sources. Les quatre tables Football-Data et leurs limites sont décrites dans le rapport de saison. La date collected_at indique le téléchargement de l’archive en UTC. published_at reste vide. La ligne du handicap correspond au domicile. Aucune cote n’a été estimée.
