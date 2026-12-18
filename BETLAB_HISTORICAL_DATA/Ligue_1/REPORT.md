# Ligue 1 française · 2010-2011 à 2025-2026

Au 17 décembre 2026, les 16 saisons régulières totalisent 5 757 rencontres, 37 clubs et 218 182 cotes individuelles. Chaque match possède une issue officielle et au moins un jeu 1N2 complet avant clôture selon le fournisseur. Les 336 fichiers CSV ont été importés dans MySQL 8.0.46. Les dossiers de saison restent indépendants.

| Saison | Matchs | Résultats | Avec 1N2 | Manquants | Prix | Prix absents ou exclus | MT à part | Heures absentes | Clôture | Statistiques | Sans exception |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2010-2011 | 380 | 380 | 380 | 0 | 11394 | 6 | 380 | 380 | 0 | 2280 | 380 |
| 2011-2012 | 380 | 380 | 380 | 0 | 11397 | 3 | 380 | 380 | 0 | 2278 | 380 |
| 2012-2013 | 380 | 380 | 380 | 0 | 12531 | 9 | 380 | 380 | 1140 | 2280 | 380 |
| 2013-2014 | 380 | 380 | 380 | 0 | 10257 | 3 | 380 | 380 | 1140 | 2280 | 379 |
| 2014-2015 | 380 | 380 | 380 | 0 | 9261 | 999 | 34 | 0 | 1140 | 2280 | 380 |
| 2015-2016 | 380 | 380 | 380 | 0 | 9114 | 6 | 34 | 0 | 1140 | 2280 | 380 |
| 2016-2017 | 380 | 380 | 380 | 0 | 9111 | 9 | 29 | 0 | 1140 | 2274 | 379 |
| 2017-2018 | 380 | 380 | 380 | 0 | 9108 | 12 | 21 | 0 | 1140 | 2280 | 380 |
| 2018-2019 | 380 | 380 | 380 | 0 | 7974 | 6 | 32 | 0 | 1140 | 2280 | 380 |
| 2019-2020 | 279 | 279 | 279 | 0 | 14506 | 2 | 21 | 0 | 7254 | 1674 | 279 |
| 2020-2021 | 380 | 380 | 380 | 0 | 19713 | 47 | 26 | 0 | 9877 | 2280 | 380 |
| 2021-2022 | 380 | 380 | 380 | 0 | 19736 | 24 | 24 | 0 | 9859 | 2280 | 380 |
| 2022-2023 | 380 | 380 | 380 | 0 | 19736 | 24 | 26 | 0 | 9873 | 2280 | 380 |
| 2023-2024 | 306 | 306 | 306 | 0 | 14940 | 972 | 27 | 0 | 7470 | 1836 | 306 |
| 2024-2025 | 306 | 306 | 306 | 0 | 19004 | 1192 | 15 | 0 | 9525 | 1836 | 305 |
| 2025-2026 | 306 | 306 | 306 | 0 | 20400 | 3468 | 23 | 0 | 10179 | 1836 | 305 |
| Total | 5 757 | 5 757 | 5 757 | 0 | 218 182 | 6 782 | 1 832 | 1 520 | 72 017 | 34 534 | 5 753 |

## Périmètre et contrôles

Les barrages de promotion et relégation sont hors du décompte du championnat régulier. Chaque paire ordonnée de clubs est unique par saison. Pour 2019-2020, les 279 rencontres disputées sont séparées des 101 rencontres non jouées à la suite de [l’arrêt du championnat](https://www.lfp.fr/assets/20200430_PV_Conseil_Administration_LFP_e824a457fa.pdf). Ces dernières figurent dans unplayed_fixtures.csv. Les trois dernières saisons ont 18 clubs et 306 rencontres chacune.

Pour des simulations standards, joindre outcomes.csv à matches.csv par match_id et filtrer standard_90min = 1. Quatre matchs nécessitent de vérifier les règles du bookmaker. Nantes–Bastia (2013) a été attribué à Bastia après une victoire nantaise sur le terrain. Bastia–Lyon (2017) a été interrompu à la pause et attribué à Lyon. La LFP a entériné les scores à l’arrêt de Montpellier–Saint-Étienne (2025) et Nantes–Toulouse (2026). Les trois rencontres interrompues n’ont pas de score de fin de temps réglementaire. Les liens de décision sont dans les fichiers outcomes.csv.

Les six catégories statistiques donnent 34 534 paires domicile et extérieur. Huit paires manquent, dont six pour Bastia–Lyon. Les chiffres des rencontres interrompues sont partiels. Les statistiques de possession, les hors-jeu et les stades ne sont pas fournis. Les 1 832 mi-temps complémentaires se trouvent dans football_data_details.csv. La seule rencontre arrêtée avant la pause n’a pas de mi-temps. Les quatre premières saisons ne comportent pas d’horaires. Neuf écarts d’horaires ultérieurs ont été arbitrés avec liens de contrôle. Les horaires restent des horaires publiés, sans garantie de la seconde réelle du coup d’envoi.

## Prix et conditions

146 165 prix avant clôture et 72 017 prix de clôture sont conservés. Sur les colonnes individuelles présentes, 6 775 cases sont vides et 7 prix à zéro ont été exclus. Aucune estimation. La double chance et le BTTS sont absents. Les cotes individuelles du total 2,5 et du handicap asiatique sont disponibles à partir de 2019-2020. Les agrégats restent séparés. Les dates de publication individuelles sont inconnues. Les prix Pinnacle 2025-2026 sont à écarter des simulations sensibles à la fraîcheur.

## Sources Ligue 1

- [Football-Data France](https://football-data.co.uk/francem.php) fournit les statistiques, les compléments et les cotes. [Conditions](https://football-data.co.uk/data.php) limitant les usages à la prédiction de matchs de championnat. Obtenir une autorisation pour l’intégration commerciale ou la redistribution.
- [OpenFootball](https://github.com/openfootball/football.json), JSON publié sous CC0 pour les saisons 2014-2015 à 2025-2026.
- Pour les quatre premières saisons, les tableaux aller-retour de Wikipédia en italien ont été normalisés sous CC BY-SA 4.0. Les révisions et attributions figurent dans les rapports de saison. [Soccerverse, cache footballcsv](https://github.com/footballcsv/france) a servi au contrôle des dates et résultats. Les droits de réutilisation de ce cache restent à confirmer.
- Les contrôles ponctuels des dates et décisions sont documentés dans les CSV de saison. Conserver les attributions et distinguer les droits de chaque fournisseur.
