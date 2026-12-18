# UEFA Champions League · 2016-2017

Collecte du 17 décembre 2026. Résultats complets sur le périmètre des tableaux de la compétition. Enrichissement partiel.

| Indicateur | Nombre |
|---|---:|
| Qualifications et barrages d’accès | 92 |
| Phase principale, finale comprise | 125 |
| Affiches attendues / collectées / avec résultat officiel | 217 / 217 / 217 |
| Affiches ou résultats officiels manquants | 0 |
| Matchs effectivement joués | 217 |
| Sans mi-temps ni score à 90 minutes | 0 |
| Avec trois prix 1N2, toutes sources | 217 |
| Sans triplet 1N2 | 0 |
| Avec triplet chez un même bookmaker identifié | 89 |
| Sans cette garantie | 128 |
| Prix individuels retenus | 13434 |
| Dont maxima de clôture | 0 |
| Dont prix anonymisés | 11847 |
| Séries horaires conservées à part | 11849 |
| Prix manquants ou exclus dans les colonnes ouverture et clôture contrôlées | 0 |
| Matchs avec au moins une statistique | 125 |
| Sans statistiques complémentaires | 92 |
| Paires statistiques disponibles, indicateurs additionnels compris | 1122 |
| Paires manquantes sur huit indicateurs principaux | 864 |

## Contrôles

22 CSV relus et importés dans MySQL 8.0.46. Unicité des références UEFA, des rencontres par date et équipes, des identifiants de prix et des indicateurs par match. Les volumes sont contrôlés par phase et les journées de groupe ou de ligue par effectif. Les qualifications comprennent les éventuels tours préliminaires. matches.csv indique les scores sur le terrain à 45 et 90 minutes, puis le cumul après prolongation et la séance de tirs au but séparément. Le résultat officiel avant tirs au but est dans outcomes.csv. Une décision sans jeu laisse les scores de terrain vides.

Aucun forfait ou report sur deux dates identifié.

## Lecture des prix

Les prix de type closing_max sont les meilleurs prix publiés par issue, parfois chez trois opérateurs différents. Les codes BTB_b1 à BTB_b32 sont anonymes. Pour chaque code, sample_index_N retient le plus grand indice complet disponible dans les 72 colonnes horaires de odds_samples.csv. L’ordre temporel exact reste à confirmer. Les prix pre_match proviennent de fiches TipsterArea. Les colonnes opening et closing reprennent les libellés du fournisseur. Les heures de publication inconnues restent vides. Les moyennes ou valeurs affichées dans odds_aggregates.csv sont exclues du total de prix. Aucun règlement de pari ne peut être déduit automatiquement d’un forfait ou d’une interruption. Ne retenir que les opérateurs et marchés adaptés à la simulation.

## Traçabilité

Les tableaux de rencontres et les statistiques des finales sont adaptés des contributeurs de Wikipédia en anglais sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Les buts par période sont recomptés à partir des minutes publiées, contrôle du total inclus. Les heures CET/CEST sont converties en UTC selon Europe/Paris. Les heures publiées peuvent correspondre au calendrier initial. Les feuilles UEFA sont référencées dans match_sources.csv. Les statistiques de match peuvent inclure la prolongation. Les cartons rouges et les exclusions sur second jaune peuvent dépendre de la convention du fournisseur.

Voir source_manifest.csv pour les URL et SHA-256, provider_matches.csv pour les correspondances externes, missing_data.csv, missing_statistics.csv et missing_odds.csv pour les absences. Sources et conditions détaillées dans SOURCES.md. Les données ne sont pas validées pour une redistribution commerciale.
