# Coupe d’Afrique des Nations · Éditions 2010 à 2025

Situation au 17 décembre 2026. Les neuf éditions sont classées par millésime officiel. Le tournoi 2025 s’achève le 18 janvier 2026. Les groupes et phases éliminatoires couvrent 365 rencontres jouées, toutes avec résultat et trois prix 1N2 disponibles. Les 1 052 résultats d’éliminatoires en supplément sont exclus des totaux principaux.

| CAN | Début | Fin | Joués | Résultats | Avec 1N2 | Même opérateur | Prix | Prix exclus | Paires manquantes | Qualif. |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2010 | 2010-01-10 | 2010-01-31 | 29 | 29 | 29 | 0 | 87 | 0 | 174 | 0 |
| 2012 | 2012-01-21 | 2012-02-12 | 32 | 32 | 32 | 32 | 668 | 1 | 192 | 134 |
| 2013 | 2013-01-19 | 2013-02-10 | 32 | 32 | 32 | 30 | 516 | 0 | 192 | 60 |
| 2015 | 2015-01-17 | 2015-02-08 | 32 | 32 | 32 | 32 | 651 | 0 | 192 | 125 |
| 2017 | 2017-01-14 | 2017-02-05 | 32 | 32 | 32 | 32 | 522 | 0 | 187 | 144 |
| 2019 | 2019-06-21 | 2019-07-19 | 52 | 52 | 52 | 52 | 1134 | 0 | 55 | 144 |
| 2021 | 2022-01-09 | 2022-02-06 | 52 | 52 | 52 | 52 | 1491 | 0 | 36 | 152 |
| 2023 | 2024-01-13 | 2024-02-11 | 52 | 52 | 52 | 52 | 1233 | 0 | 36 | 142 |
| 2025 | 2025-12-21 | 2026-01-18 | 52 | 52 | 52 | 52 | 1540 | 2 | 102 | 151 |
| Total | | | 365 | 365 | 365 | 334 | 7842 | 3 | 1166 | 1052 |

## Utilisation

- Les 7 842 prix individuels comprennent 375 maxima de clôture par issue. Pour 334 matchs, un opérateur identifié offre le triplet entier. Les 29 rencontres de 2010 et deux quarts de finale de 2013 n’ont que des maxima individuels. Ne pas supposer que les meilleurs prix étaient disponibles simultanément. Trois prix de double chance égaux à 1,00 ont été écartés. La couverture varie selon le marché et les dates de publication sont inconnues.
- Les feuilles de match fournissent les cartons des 365 rencontres. Les tirs totaux sont disponibles pour 189 matchs. Parmi les huit indicateurs suivis par équipe, 1 166 paires domicile–extérieur manquent. Les 2 672 paires enregistrées incluent aussi des sous-catégories de cartons et des arrêts. Consulter missing_statistics.csv et missing_data.csv. Les définitions des cartons figurent dans chaque rapport.
- La CAN 2010 compte 29 matchs disputés. Les trois affiches annulées du Togo sont isolées dans excluded_fixtures.csv. Pour la finale 2025, le TAS a confirmé la victoire du Sénégal 1-0 après prolongation. Le résultat à 90 minutes est 0-0. L’ancienne décision administrative est conservée pour audit. Les décalages de dates et les trois lignes statistiques 2025 dont les colonnes ont été réalignées sont indiqués dans discrepancies.csv.
- Le score à 90 minutes est distinct du score cumulé après prolongation et des tirs au but. outcomes.csv distingue le résultat réglementaire et le vainqueur. Les scores ont été rapprochés des résultats internationaux et des minutes des buts. La décision du TAS prime pour la dernière finale. Les références externes proviennent de plusieurs fournisseurs et doivent être lues avec leur source.
- qualifiers.csv conserve séparément les résultats disponibles des campagnes 2012 à 2025, avec ville, pays et neutralité. La sélection utilise les périodes de campagne et le libellé African Cup of Nations qualification du fournisseur. Les éliminatoires 2010 sont antérieurs à la période. Ces compléments ne sont pas garantis exhaustifs et ne disposent pas de cotes dans cet export.

## Contrôles et reprise

Les 207 CSV ont été importés dans neuf bases MySQL 8.0.46 distinctes. Vérification des volumes, des jointures, des scores, de la composition des groupes, des cotes supérieures à 1 et de l’unicité des identifiants. Chaque dossier contient un script d’import pour base vide et mysql_check.txt. Les fichiers sont en UTF-8, séparateur virgule, champs vides lus en NULL. Pour reprendre, vérifier les empreintes SHA-256 et compléter par match_id sans écraser les données existantes. Les sélections utilisent des identifiants NAT_ propres aux équipes nationales.

## Sources CAN

Les tableaux adaptés sont ventilés par édition. Les URL, dates de récupération et empreintes SHA-256 des fichiers exploités sont conservées dans source_manifest.csv. Les licences indiquées sont celles annoncées par les contributeurs. Elles ne garantissent pas les droits des tiers.

- Contributeurs de Wikipédia en anglais, articles de chaque édition, des groupes, de la phase éliminatoire et des finales. Adaptation HTML vers CSV sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), avec attribution et partage à l’identique. Les articles sont identifiés par ligne. Les liens d’origine aux comptes rendus sont conservés quand disponibles et n’ont pas tous fait l’objet d’une vérification indépendante.
- [Mart Jürisoo, International football results](https://github.com/martj42/international_results), CSV sous CC0, pour le contrôle des scores et le supplément d’éliminatoires. L’ordre des équipes est rapproché de celui du tournoi. Pour la finale 2025, le [TAS, affaire 12295, 24 novembre 2026](https://www.tas-cas.org/generated/assets/lists/dceab111-07bc-435f-b5f9-de88eff9db72/CAS%20Media%20Release_12295_decision.pdf) confirme le 1-0 sénégalais. Le résultat administratif antérieur est conservé uniquement pour audit.
- [Kaunitz, Zhong et Kreiner, Beat the Bookie](https://www.kaggle.com/datasets/austro/beat-the-bookie-worldwide-football-dataset), CSV 2010 à 2015, prix 1N2 maximaux par issue, moyennes et effectifs. Extraits adaptés sous CC BY-SA 4.0.
- [TipsterArea](https://tipsterarea.com/), HTML 2012 à 2026, prix affichés avant match et pages journalières. Les valeurs displayed sont rangées dans average_odds par compatibilité. Leur méthode de calcul reste à confirmer. Autorisation de stockage en production et de réutilisation commerciale à vérifier.
- [Tony Gordon Jr](https://www.kaggle.com/datasets/tonygordonjr/football-match-statistics-and-more), CSV de contrôles et de statistiques partielles de 2015 à 2023, droits à confirmer. [Ahmed Tarek](https://www.kaggle.com/datasets/ahmedtarek26/afcon-23-world-cup-2022-womens-world-cup-2023), CSV 2023, identifiants et contrôles, MIT déclarée. [Dhrubang Talukdar](https://www.kaggle.com/datasets/dhrubangtalukdar/afcon-202526-complete-match-statistics), statistiques CSV de la CAN 2025, Apache 2.0 déclarée.
- Préserver les attributions et vérifier les droits de stockage, d’extraction récurrente et de redistribution auprès des fournisseurs avant toute exploitation commerciale dans BETLAB.
