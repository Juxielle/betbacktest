# Backtest des 35 configurations

Depuis le dossier `web`, lancer `npm run backtest:grid` pour démarrer ou reprendre un calcul interrompu. Un seul processus doit écrire les rapports à la fois. L’interface peut rester ouverte pendant le calcul.

Le script utilise les archives de `backend/storage/app/private/training` et le rapport de référence `web/public/model-report.json`. Si ce dernier manque, le produire avec `npm run backtest:models`. Le méta-modèle utilise les performances de référence des seules saisons terminées avant le groupe évalué.

Les 35 configurations croisent 2, 4, 6, 8 et 10 tickets avec 2, 5, 8, 10, 15, 18 et 20 matchs par ticket. Chaque modèle génère un lot indépendant par configuration et par groupe. La mise par ticket reprend celle du rapport de référence. Le budget engagé par simulation varie donc selon le nombre de tickets.

## Lecture des résultats

- L’onglet Modèles lit les rapports de `public/model-grid`. Le fichier `results.csv` contient une ligne par modèle et par configuration, toutes compétitions et saisons confondues.
- Un groupe est publié après calcul de toutes ses configurations. Les groupes de début de saison sont traités en premier pour chaque compétition. Les premiers classements surreprésentent donc les situations avec peu d’historique.
- Un lot non généré est exclu des mises, retours et taux. Comparer aussi le nombre de simulations générées. Un modèle qui échoue souvent peut avoir un rendement calculé sur un sous-ensemble très réduit.
- Une simulation bénéficiaire rapporte davantage que la mise de tout le lot. Un ticket gagnant suffit pour compter la simulation comme couverte, même si le bilan du lot reste négatif.
- Le ROI est le bilan net divisé par le montant total misé. Une cellule de taux vide indique un dénominateur nul.

## Reprise

Le fichier `node_modules/.cache/grid/active.json` indique le répertoire de calcul. Il dépend du moteur, des archives et du rapport de référence. Les fichiers `.json.partial` conservent les configurations terminées du groupe en cours. Les fichiers des groupes contiennent les erreurs de génération par modèle dans `errors`. Supprimer le cache de dépendances fait perdre ces points de reprise.

Pour reconstruire les exports à partir des seuls groupes terminés après un arrêt, lancer `node scripts/publish-grid.mjs`. Un site servi depuis `dist` affiche les données copiées lors du dernier build. Le serveur de développement lit directement les exports actualisés.
