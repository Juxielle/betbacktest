# Ligue Europa de l’UEFA · 2010-2011 à 2025-2026

Bilan du 17 décembre 2026. Les 16 saisons couvrent 3 229 affiches de qualification et 3 046 de phase principale. Sur 6 275 résultats officiels, deux concernent des forfaits sans jeu. Deux autres rencontres ont été arrêtées avant la fin. Les 6 271 autres affiches ont un score à 90 minutes. Les sept entrées dans excluded_fixtures.csv comprennent six annulations et une rencontre abandonnée, rejouée depuis le début.

| Saison | Qualif. | Principale | Total | Résultats | Avec 1N2 | Sans 1N2 | Même opérateur nommé | Prix | Prix absents ou exclus¹ | Avec stats | Paires manquantes² |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2010-2011 | 276 | 205 | 481 | 481 | 481 | 0 | 4 | 1476 | 0 | 1 | 3840 |
| 2011-2012 | 275 | 205 | 480 | 480 | 480 | 0 | 5 | 1515 | 0 | 1 | 3832 |
| 2012-2013 | 274 | 205 | 479 | 479 | 479 | 0 | 7 | 1521 | 0 | 1 | 3824 |
| 2013-2014 | 274 | 205 | 479 | 479 | 479 | 0 | 6 | 1511 | 1 | 1 | 3824 |
| 2014-2015 | 278 | 205 | 483 | 483 | 483 | 0 | 5 | 1515 | 0 | 205 | 3042 |
| 2015-2016 | 270 | 205 | 475 | 475 | 475 | 0 | 295 | 18801 | 0 | 262 | 1707 |
| 2016-2017 | 263 | 205 | 468 | 468 | 468 | 0 | 109 | 28911 | 0 | 281 | 1502 |
| 2017-2018 | 268 | 205 | 473 | 473 | 471 | 2 | 471 | 8271 | 0 | 283 | 1600 |
| 2018-2019 | 314 | 205 | 519 | 519 | 519 | 0 | 519 | 25478 | 3258 | 277 | 1939 |
| 2019-2020 | 314 | 197 | 511 | 511 | 511 | 0 | 511 | 28490 | 126 | 269 | 1940 |
| 2020-2021 | 157 | 205 | 362 | 362 | 362 | 0 | 362 | 20036 | 138 | 204 | 1265 |
| 2021-2022 | 36 | 139 | 175 | 175 | 175 | 0 | 175 | 9800 | 0 | 146 | 236 |
| 2022-2023 | 34 | 141 | 175 | 175 | 175 | 0 | 175 | 9800 | 0 | 145 | 248 |
| 2023-2024 | 34 | 141 | 175 | 175 | 175 | 0 | 175 | 9801 | 26 | 170 | 60 |
| 2024-2025 | 80 | 189 | 269 | 269 | 269 | 0 | 269 | 15064 | 0 | 269 | 4 |
| 2025-2026 | 82 | 189 | 271 | 271 | 271 | 0 | 271 | 15176 | 0 | 260 | 88 |
| Total | 3229 | 3046 | 6275 | 6275 | 6273 | 2 | 3359 | 197166 | 3549 | 2775 | 28951 |

¹ Le décompte couvre les colonnes individuelles contrôlées dans les relevés disponibles. Le nombre de prix théoriques de tous les marchés est inconnu. Voir missing_data.csv pour les marchés manquants par match et missing_odds.csv pour les valeurs absentes ou écartées.

² Une paire regroupe les valeurs des deux équipes pour un indicateur. Les huit indicateurs contrôlés sont les tirs, tirs cadrés, corners, cartons jaunes, cartons rouges, possession, fautes et hors-jeu. 3 500 affiches sont sans statistiques supplémentaires. De 2010-2011 à 2013-2014, les statistiques sont limitées aux finales. Les 25 526 paires livrées incluent des indicateurs additionnels tels que les arrêts. Les statistiques peuvent inclure les prolongations.

## Matchs sans triplet de cotes individuelles

- 2017-2018 · Rheindorf Altach – Dynamo Brest · UEL_2021835
- 2017-2018 · Dynamo Brest – Rheindorf Altach · UEL_2021875

Les rencontres entre Altach et le Dynamo Brest en juillet 2017 disposent d’indications journalières dans odds_aggregates.csv, sans opérateur identifié. Elles ne sont pas comptées comme cotées dans odds.csv.

## Choix pour le backtesting

- Filtrer odds.csv sur 1X2, regrouper par match_id, bookmaker et odds_type. Exiger les sélections 1, X et 2 et exclure les codes anonymes BTB_b pour reproduire les 3 359 matchs avec triplet chez un même opérateur identifié. Les prix ne garantissent ni simultanéité ni disponibilité au montant souhaité.
- Les 197 166 prix retenus incluent 7 152 maxima de clôture par issue et 40 584 prix anonymisés. Ces derniers reprennent le plus grand indice complet de chaque série de 72 colonnes sans présumer l’ordre de publication. Les 40 849 séries conservées à part ne sont pas à ajouter au total des prix. Les horaires de collecte ne sont pas les dates de publication.
- Le résultat officiel avant tirs au but figure dans outcomes.csv. Les colonnes après prolongation correspondent au cumul. Les tirs au but sont séparés. Pour les simulations ordinaires, examiner standard_90min et exceptions.csv. Les décisions disciplinaires ne déterminent pas à elles seules le règlement des paris.
- Les deux forfaits sans jeu concernent Lincoln Red Imps–Prishtina et Villarreal–Qarabağ en 2020. Anorthosis–Dila Gori en 2012 et Kukësi–Legia en 2015 ont été arrêtés. Sant Julià–MYPA en juillet 2010 a été rejoué. Le premier essai est conservé à part. Les deux rencontres Leipzig–Spartak de 2022 ont été annulées. Les journées tiennent compte des reports Arsenal–PSV en 2022 et Villarreal–Maccabi Haïfa en 2023.
- Les phases principales ont 205 résultats de 2010-2011 à 2020-2021, sauf 2019-2020 avec 197. Les trois saisons suivantes en ont 139, 141 et 141. Depuis 2024-2025, chacune compte 189 résultats. Les identifiants de clubs normalisés sont propres à cette compétition. Le champ country désigne l’association sportive.

## Contrôles et reprise

368 CSV importés dans 16 bases MySQL 8.0.46 distinctes. Unicité des identifiants, des affiches par date et équipes et des indicateurs, contrôle de l’effectif de chaque groupe et journée. Les 6 275 affiches ont des identifiants UEFA distincts. Les tables de rapprochement indiquent les contrôles complémentaires. Les liens aux feuilles UEFA ne signifient pas une vérification individuelle de chaque document. Les scripts import_mysql8.sql ciblent une base de transit vide par saison. Les valeurs absentes deviennent NULL. Vérifier SHA256SUMS avant reprise et compléter par match_id sans écraser les observations existantes.

## Sources de la Ligue Europa

Le manifeste de chaque saison indique les URL exactes, les dates de récupération UTC et les empreintes SHA-256 des fichiers utilisés. Les fichiers multisaisons ont été filtrés avant export. Les licences déclarées par les contributeurs ne garantissent pas les droits sur les éléments de tiers.

- Contributeurs de Wikipédia en anglais, tableaux HTML des qualifications, phases principales et statistiques de finale, de 2010-2011 à 2025-2026. Adaptations en CSV sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Les articles sont référencés dans les fichiers. Les identifiants et liens [UEFA](https://www.uefa.com/uefaeuropaleague/) proviennent de ces tableaux. Toutes les feuilles de match n’ont pas été relues individuellement.
- [Lisandro Kaunitz, Shenjun Zhong et Javier Kreiner, Beat the Bookie](https://www.kaggle.com/datasets/austro/beat-the-bookie-worldwide-football-dataset), CSV compressés, moyennes et maxima 1N2 jusqu’en 2015 puis séries horaires anonymes en 2015 et 2016. Extraits adaptés sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), attribution et partage à l’identique.
- [Archangel0x01](https://www.kaggle.com/datasets/archangel0x01/football-odds-movements-2018-2026), CSV matches et match_closing, à partir de 2018-2019. Ouverture et clôture 1N2, handicaps asiatiques et totaux. Licence MIT déclarée. Conserver les mentions requises lors de toute redistribution. Mouvements intermédiaires exclus.
- [TipsterArea](https://tipsterarea.com/), pages HTML ponctuelles et compléments de couverture de 2010 à 2018 et en 2023. Prix avant match par bookmaker et indications des pages journalières. Les prix marqués displayed dans la colonne average_odds sont des indications sans méthode de calcul garantie. Les droits de stockage en production et de réutilisation commerciale restent à confirmer.
- [Ivan Posinovec](https://www.kaggle.com/datasets/ivanposinovec/football-matches-from-europe-and-south-america), CSV de statistiques de 2014-2015 à 2022-2023, CC0 déclarée. [Omar Ameen](https://www.kaggle.com/datasets/omarameen99/football-matches-data-from-soccerway), CSV, 2024-2025 et 2025-2026, Apache 2.0 déclarée.
- [Tony Gordon Jr](https://www.kaggle.com/datasets/tonygordonjr/football-match-statistics-and-more), CSV, contrôles et statistiques complémentaires entre 2015-2016 et 2024-2025. [rtx666x3](https://www.kaggle.com/datasets/rtx666x3/all-time-uefa-competitions-results), CSV de contrôle des scores de 2010 à 2026. Réutilisation à confirmer pour ces deux sources. Seules les concordances vérifiées sont signalées dans provider_matches.csv pour la seconde.
- Vérifier les conditions des fournisseurs avant tout téléchargement récurrent, stockage de production, intégration SaaS ou redistribution. Obtenir les autorisations nécessaires lorsque les droits sont incertains. Les sources ne sont pas assorties d’une autorisation commerciale générale.
