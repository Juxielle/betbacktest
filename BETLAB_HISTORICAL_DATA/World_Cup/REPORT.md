# Coupe du monde masculine de la FIFA · 2006 à 2026

Les six phases finales sont terminées et vérifiées au 17 décembre 2026. Les 424 rencontres ont un score à 90 minutes et trois prix 1N2. Les éliminatoires ne sont pas inclus.

| Édition | Matchs | Résultats | Avec 1N2 | Même bookmaker | Prix | Sans heure de publication | Prix écartés | Relevés avant match valides | Tardifs | Direct |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2006 | 64 | 64 | 64 | 16 | 193 | 193 | 0 | 0 | 0 | 0 |
| 2010 | 64 | 64 | 64 | 0 | 4310 | 192 | 0 | 39537 | 0 | 0 |
| 2014 | 64 | 64 | 64 | 64 | 8238 | 2610 | 0 | 95638 | 0 | 46501 |
| 2018 | 64 | 64 | 64 | 64 | 9474 | 2944 | 0 | 118710 | 22 | 24476 |
| 2022 | 64 | 64 | 64 | 64 | 13402 | 4862 | 2 | 91813 | 0 | 36303 |
| 2026 | 104 | 104 | 104 | 104 | 22183 | 7881 | 14 | 182429 | 794 | 215555 |
| Total | 424 | 424 | 424 | 312 | 57800 | 18682 | 16 | 528127 | 816 | 322835 |

## Lecture des données

Les 3 392 paires de statistiques couvrent les tirs, tirs cadrés, corners, cartons jaunes et rouges, possession, fautes et hors-jeu. Aucune paire ne manque. Les scores après prolongation sont cumulatifs. Les tirs au but sont séparés. Pour les matchs qui changent de jour en UTC, prendre kickoff_datetime_utc dans match_sources.csv. Les 12 inversions d’équipes dans la source de statistiques sont corrigées dans les tables normalisées.

Les prix de odds.csv sont comptés par sélection. Pour 48 matchs de 2006 et 64 de 2010, les trois maxima 1N2 proviennent de plusieurs opérateurs. Les marchés de score exact, handicap européen et mi-temps restent à compléter. Les fichiers missing_data.csv détaillent les lacunes sans additionner des unités différentes.

Les relevés de prix contiennent plusieurs sélections par ligne. Leurs premières et dernières observations valides par ligne de pari sont déjà représentées dans odds.csv. Éviter les doubles comptes. Parmi les relevés étiquetés avant match, 816 ont été exclus des prix normalisés car ils sont horodatés au coup d’envoi ou après. Les mouvements en direct sont isolés. Pour un test chronologique, exclure les prix sans heure de publication et vérifier la chronologie des données du fournisseur.

## Contrôles et reprise

Les 153 CSV ont été chargés dans six bases MySQL 8.0.46 séparées. Les contrôles portent sur les volumes, les jointures, les journées de groupe, les scores, les doublons et les prix. Chaque édition comprend les scripts d’import, les comptages, les sources et son rapport. Les fichiers sont en UTF-8, séparateur virgule, champs vides importés en NULL. Pour reprendre, contrôler les empreintes SHA-256 et compléter par match_id et odds_id. Dernière édition terminée en 2026. Aucune édition en attente dans la période demandée.

## Sources et droits du Mondial

- Contributeurs de Wikipédia en anglais, pages des groupes, phases à élimination directe et finale 2014. Adaptation en CSV sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Les liens vers les fiches FIFA sont repris des articles et n’ont pas tous été consultés séparément. Les minutes de temps additionnel sont ramenées à la minute réglementaire de la période.
- [Mart Jürisoo](https://github.com/martj42/international_results), résultats internationaux sous CC0. Les 424 scores avant tirs au but ont été comparés après alignement des équipes.
- [archangel0x01](https://www.kaggle.com/datasets/archangel0x01/fifa-world-cup-in-play-odds-and-match-data), licence MIT déclarée. Statistiques et historiques de prix. Le fournisseur signale qu’un flux omet l’année et qu’il la déduit du match. Les heures publiées restent celles du fournisseur. Les définitions des tirs cadrés et des cartons peuvent varier d’une édition à l’autre.
- [Kaunitz, Zhong et Kreiner](https://www.kaggle.com/datasets/austro/beat-the-bookie-worldwide-football-dataset), Beat the Bookie, extraits 2006 à 2014 sous CC BY-SA 4.0. Les maxima de clôture par issue peuvent provenir d’opérateurs différents. Les moyennes figurent séparément dans odds_aggregates.csv.
- [Celso Chamochumbi, Doc’s Sports, 16 juin 2006](https://www.docsports.com/world-cup/united-states-italy.html), Italie–États-Unis. Les cotes américaines Bodog de −250, +600, +600 et −150 pour moins de 2,5 buts sont converties en décimal à sept décimales au maximum. L’heure exacte de publication est inconnue.
- [TipsterArea](https://tipsterarea.com/), pages des matchs de 2014 à 2026. Les prix affichés par opérateur sont classés pre_match. Les valeurs journalières displayed sont séparées dans average_odds, leur méthode de calcul reste à confirmer.
- En 2014, deux fiches statistiques vides encodées en zéros sont remplacées dans statistics.csv à partir de [Reuters, Colombie–Uruguay](https://sports.yahoo.com/soccer-colombia-v-uruguay-match-statistics-215311914--sow.html) et de la [finale Allemagne–Argentine](https://en.wikipedia.org/wiki/2014_FIFA_World_Cup_final). Les possessions d’Allemagne–Portugal 2014 et Égypte–Uruguay 2018, dont les sommes initiales faisaient 97 et 101 %, proviennent du [jeu de données d’Isfak Iqbal Chowdhuruy](https://www.kaggle.com/datasets/isfakiqbalchowdhuruy/fifa-mens-world-cup-dataset-1970-2022), CC0 déclaré.
- Les extraits sont ventilés par édition. Les empreintes SHA-256 de source_manifest.csv identifient les documents exploités. Les licences déclarées par les contributeurs ne garantissent pas les droits des tiers. Vérifier les autorisations de stockage, de redistribution et d’usage commercial avant exploitation.
