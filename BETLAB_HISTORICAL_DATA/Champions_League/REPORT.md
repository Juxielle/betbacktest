# Ligue des champions de l’UEFA · 2010-2011 à 2025-2026

Bilan du 17 décembre 2026. Les 16 saisons couvrent 1 408 affiches de qualification et 2 122 de phase principale. Sur les 3 530 résultats officiels, 3 527 correspondent à des rencontres jouées. Les trois autres sont des forfaits sans jeu. Aucun résultat officiel ne manque dans les tableaux recensés.

| Saison | Qualif. | Principale | Total | Résultats | Avec 1N2 | Sans 1N2 | Même opérateur nommé | Prix | Prix absents ou exclus¹ | Avec stats | Paires manquantes² |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2010-2011 | 88 | 125 | 213 | 213 | 212 | 1 | 3 | 651 | 0 | 1 | 1696 |
| 2011-2012 | 88 | 125 | 213 | 213 | 213 | 0 | 2 | 657 | 0 | 1 | 1696 |
| 2012-2013 | 88 | 125 | 213 | 213 | 213 | 0 | 1 | 657 | 0 | 1 | 1696 |
| 2013-2014 | 88 | 125 | 213 | 213 | 213 | 0 | 2 | 657 | 0 | 1 | 1696 |
| 2014-2015 | 90 | 125 | 215 | 215 | 215 | 0 | 12 | 852 | 0 | 124 | 1223 |
| 2015-2016 | 92 | 125 | 217 | 217 | 217 | 0 | 110 | 10395 | 0 | 125 | 860 |
| 2016-2017 | 92 | 125 | 217 | 217 | 217 | 0 | 89 | 13434 | 0 | 125 | 864 |
| 2017-2018 | 94 | 125 | 219 | 219 | 219 | 0 | 219 | 3855 | 0 | 125 | 876 |
| 2018-2019 | 91 | 125 | 216 | 216 | 215 | 1 | 215 | 10715 | 1204 | 125 | 852 |
| 2019-2020 | 91 | 119 | 210 | 210 | 210 | 0 | 210 | 11748 | 12 | 119 | 846 |
| 2020-2021 | 53 | 125 | 178 | 178 | 178 | 0 | 178 | 9866 | 60 | 145 | 304 |
| 2021-2022 | 93 | 125 | 218 | 218 | 218 | 0 | 218 | 12208 | 0 | 182 | 441 |
| 2022-2023 | 89 | 125 | 214 | 214 | 214 | 0 | 214 | 11984 | 0 | 207 | 447 |
| 2023-2024 | 89 | 125 | 214 | 214 | 214 | 0 | 214 | 11971 | 2 | 206 | 618 |
| 2024-2025 | 90 | 189 | 279 | 279 | 279 | 0 | 279 | 15600 | 24 | 279 | 1 |
| 2025-2026 | 92 | 189 | 281 | 281 | 281 | 0 | 281 | 15724 | 12 | 280 | 30 |
| Total | 1408 | 2122 | 3530 | 3530 | 3528 | 2 | 2247 | 130974 | 1314 | 2046 | 14146 |

¹ Les prix absents ou exclus sont comptés dans les colonnes contrôlées de l’archive d’ouverture et de clôture. Pour les autres sources, la liste exhaustive des prix attendus est inconnue. Le détail des marchés manquants figure dans missing_data.csv.

² Une paire désigne un indicateur renseigné pour les deux équipes. Les huit indicateurs contrôlés sont les tirs, tirs cadrés, corners, cartons jaunes et rouges, possession, fautes et hors-jeu. Sur 1 484 rencontres sans statistique complémentaire, une grande partie concerne les premières saisons, où seules les finales sont couvertes de 2010-2011 à 2013-2014. Les 17 062 paires livrées comprennent aussi des indicateurs supplémentaires, dont les arrêts. Les chiffres peuvent inclure les prolongations.

## Choix pour les simulations

- Dans odds.csv, filtrer market = 1X2, puis regrouper par match_id, bookmaker et odds_type. Vérifier les trois sélections 1, X et 2 et exclure les codes anonymes BTB_b pour reproduire le périmètre de 2 247 affiches. La présence de trois prix ne garantit ni les limites de mise ni leur disponibilité simultanée. Les marchés handicap asiatique, totaux, double chance, BTTS et remboursement en cas de nul ont une couverture variable.
- Les 130 974 prix incluent 3 204 maxima de clôture et 20 280 prix anonymisés sélectionnés dans les séries horaires. Les 20 352 lignes de séries sont livrées séparément dans odds_samples.csv. Ne pas additionner ces lignes au total des prix. La date de collecte ne correspond pas à la publication. Les prix libellés displayed sont les valeurs de la page journalière et ne garantissent pas une moyenne de marché.
- Le forfait de Santa Coloma face à Birkirkara en juin 2010 est sans prix. Pour Santa Coloma–Drita du 26 juin 2018, seule la page journalière indique 3,60 / 2,95 / 1,97 dans odds_aggregates.csv. Aucun opérateur n’est identifié pour ce triplet. Les deux rencontres sont exclues des 3 528.
- En 2020, Drita–Linfield et KÍ–Slovan Bratislava ont des prix publiés et des décisions sans jeu. Celtic–Legia en 2014 s’est terminé 0-2 sur le terrain, puis a été attribué 3-0. Galatasaray–Juventus en 2013 et Paris–İstanbul Başakşehir en 2020 ont repris le lendemain. Consulter exceptions.csv. outcomes.csv donne le résultat officiel avant les tirs au but. Les prolongations sont cumulées, les tirs au but stockés séparément. Les matchs ordinaires sont signalés par standard_90min = 1.
- Les noms de clubs sont normalisés au sein de cette compétition. Le pays suit l’association sportive. Les identifiants de clubs ne sont pas rapprochés automatiquement avec ceux des championnats nationaux. L’identifiant externe de chaque rencontre renvoie à l’UEFA.

## Vérification et reprise

Les 352 CSV ont été importés dans 16 bases MySQL 8.0.46 distinctes, puis les volumes, liens aux équipes et tours, identifiants et nombres de prix ont été vérifiés. Les scripts import_mysql8.sql ciblent une base de transit vide par saison. Les champs CSV vides sont lus en NULL. Les rapports mysql_check.txt enregistrent les volumes. Les identifiants de match sont uniques sur les seize saisons. Pour compléter un lot, contrôler les empreintes SHA-256 puis joindre les fichiers par match_id. Préserver les observations existantes et ne compléter que les champs ou relevés absents. La saison 2019-2020 comporte 119 rencontres de phase principale, les deux dernières saisons 189 chacune.

## Sources de la Ligue des champions

Chaque dossier contient les URL exactes, dates UTC de récupération et empreintes SHA-256 des documents exploités dans source_manifest.csv. Les archives multisaisons ont été filtrées avant export. Les licences sont celles indiquées par les contributeurs. Elles ne garantissent pas les droits sur les bases ou marques de tiers.

- Contributeurs de Wikipédia en anglais, 2010-2011 à 2025-2026, HTML. Tableaux de qualifications, groupes ou ligue, phase éliminatoire et finale adaptés en CSV. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), attribution et partage à l’identique. Les liens des articles figurent dans les tables et le manifeste. [UEFA](https://www.uefa.com/uefachampionsleague/) fournit les références des matchs présentes dans ces articles. Les liens ne signifient pas que les 3 530 feuilles ont été relues séparément.
- [Lisandro Kaunitz, Shenjun Zhong et Javier Kreiner, Beat the Bookie](https://www.kaggle.com/datasets/austro/beat-the-bookie-worldwide-football-dataset), fichiers CSV compressés. Moyennes et maxima 1N2 de clôture jusqu’en 2015, séries horaires anonymes 2015-2016. Extraits adaptés sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Ne pas supposer que les maxima étaient accessibles chez un seul opérateur.
- [Archangel0x01](https://www.kaggle.com/datasets/archangel0x01/football-odds-movements-2018-2026), CSV matches et match_closing, saisons 2018-2019 à 2025-2026. Ouverture et clôture 1N2, handicaps asiatiques et totaux, selon disponibilité. Licence MIT déclarée, conserver les mentions applicables lors de toute redistribution. Les mouvements intermédiaires ne sont pas intégrés.
- [TipsterArea](https://tipsterarea.com/), fiches HTML ponctuelles ou compléments de couverture entre 2011 et 2023. Prix publiés avant match, marchés variables. Les valeurs de la page journalière sont des indications affichées sans opérateur identifié. Les URL des fiches sont conservées. Droits de stockage durable et de réutilisation commerciale à confirmer.
- [Ivan Posinovec](https://www.kaggle.com/datasets/ivanposinovec/football-matches-from-europe-and-south-america), CSV, 2014-2015 à 2022-2023, statistiques, CC0 déclarée. [Omar Ameen](https://www.kaggle.com/datasets/omarameen99/football-matches-data-from-soccerway), CSV, 2024-2025 et 2025-2026, statistiques, Apache 2.0 déclarée. [Ramostherunning](https://www.kaggle.com/datasets/ramostherunning/champions-league-historical-match-20202026), CSV, compléments statistiques à partir de 2020-2021, conditions de réutilisation non établies.
- Les sources sont des fichiers publics ou des pages consultables. Vérifier les conditions de chaque fournisseur avant stockage en production, téléchargement récurrent, intégration SaaS ou redistribution. Obtenir les autorisations nécessaires pour les contenus sans licence explicite. Les prix restent des relevés historiques et ne constituent pas un conseil de pari.
