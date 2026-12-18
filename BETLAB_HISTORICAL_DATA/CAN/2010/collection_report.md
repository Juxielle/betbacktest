# CAN 2010 · Phase finale

Du 2010-01-10 au 2010-01-31. Collecte vérifiée le 17 décembre 2026.

| Indicateur | Nombre |
|---|---:|
| Matchs attendus, récupérés et avec résultat | 29 |
| Sans résultat ou sans prix 1N2 | 0 |
| Avec trois prix 1N2 | 29 |
| Avec triplet chez un même opérateur identifié | 0 |
| Prix individuels | 87 |
| Dont maxima par issue | 87 |
| Prix écartés | 0 |
| Paires statistiques enregistrées | 116 |
| Matchs avec tirs totaux | 0 |
| Paires manquantes sur huit indicateurs | 174 |
| Résultats supplémentaires de qualification | 0 |

Les trois matchs du Togo, annulés après le retrait de la sélection, figurent dans excluded_fixtures.csv. Les éliminatoires de cette édition sont antérieurs à 2010.

Les 23 CSV ont été importés dans une base MySQL 8.0.46 vide. Voir mysql_check.txt. Les contrôles couvrent les volumes, les jointures, les doublons, les équipes par journée et les scores. Les temps réglementaires et mi-temps sont calculés à partir des minutes des buts en incluant le temps additionnel. Les prolongations sont cumulées et les tirs au but séparés. Le champ result_90min sert aux marchés réglementaires. Les dates de match sont locales et les heures normalisées en UTC.

Les cartons sont comptés à partir des pictogrammes des compositions. yellow_cards désigne les jaunes simples, second_yellow les expulsions pour deuxième avertissement, direct_red les rouges directs et red_cards la somme des deux types d’expulsion. Ne pas additionner les quatre colonnes. Un zéro indique l’absence de pictogramme correspondant sur une feuille disponible. La couverture des tirs, cartons, corners, fautes, possession et hors-jeu est détaillée dans missing_statistics.csv. Les tirs et autres statistiques peuvent inclure la prolongation.

Les maxima closing_max peuvent provenir de plusieurs opérateurs. Les cotes pre_match n’ont pas d’heure de publication vérifiée. Les données de marché non disponibles restent absentes. Les dates de collecte ne sont pas des dates de publication. Les prix agrégés sont séparés. Les résultats supplémentaires de qualifiers.csv sont limités aux entrées disponibles du fournisseur, sans garantie d’exhaustivité ni distinction systématique des prolongations. Ils sont exclus des totaux de phase finale. Les sources et droits sont documentés dans SOURCES.md et source_manifest.csv.
