# Actualité sportive

Le flux alimente **Matchs → Actualité** avec les rencontres API-Football des saisons courantes. Le solde et les mises restent virtuels.

## Activation

Dans `backend/.env`, renseigner `API_FOOTBALL_KEY` et adapter `API_FOOTBALL_DAILY_QUOTA` au forfait. Pour compléter les cotes européennes 1X2, totaux et handicaps, renseigner aussi `THE_ODDS_API_KEY` et `THE_ODDS_API_MONTHLY_QUOTA`. Conserver les clés côté serveur. Vérifier les droits d’affichage et de diffusion avant ouverture au public.

Depuis le dossier backend, après configuration de MySQL et du cache partagé, exécuter

```shell
php artisan migrate
php artisan config:clear
php artisan sports:sync --force
php artisan schedule:work
```

Lancer une seule instance de `schedule:work` en local. En production, superviser ce processus ou appeler `php artisan schedule:run` chaque minute. La commande manuelle demande un cycle immédiat dans la limite des quotas et traite au plus huit recherches individuelles de cotes. Le planificateur poursuit les mises à jour. Le règlement peut aussi être déclenché avec `php artisan lab:settle`.

## Saison exclue du forfait API-Football

Lorsqu’API-Football refuse une saison pour une raison de forfait, le moteur met cette saison en pause pendant 24 h. Si The Odds API est configurée, il importe alors les événements disponibles pour chaque compétition disposant d’une clé sport. Le calendrier couvre les rencontres publiées par cette source et peut être partiel.

The Odds API est interrogée pour les cotes au maximum une fois par compétition ayant des matchs à venir dans la journée de Libreville. Les compétitions les moins récemment servies passent en premier, puis celles qui ont le plus de matchs et enfin celles dont le coup d’envoi est le plus proche. Un appel de trois marchés coûte 3 crédits. Le plafond de 16 crédits par jour permet au maximum trois compétitions pour les cotes. Le compteur se renouvelle à minuit à Libreville. Les appels de cotes préservent au moins 35 % du plafond journalier pour les résultats, ou davantage si plus de trois compétitions ont déjà des tickets à régler dans la journée. Les actualisations manuelles respectent les deux plafonds et la limite quotidienne par compétition. Une tentative est comptée avant envoi, même en cas d’erreur. Le calendrier gratuit reste disponible.

Une cote The Odds API acceptée à l’import reste utilisable jusqu’au coup d’envoi sauf retrait, nouvelle offre ou changement de rencontre. L’interface indique son ancienneté. Le prix est celui d’un relevé et peut différer de celui proposé ensuite par le bookmaker.

Pour les événements de secours, la recherche du résultat commence 105 minutes après le dernier coup d’envoi de la compétition pour la journée locale et reprend au plus une fois par heure par compétition pendant trois jours. Les compétitions qui débloquent le plus de tickets passent en premier. Les recherches sans ticket laissent deux crédits par compétition ayant encore des tickets à régler plus tard dans la journée. Le moteur règle automatiquement les cinq championnats nationaux configurés quand le fournisseur confirme la fin du match. En coupe, le score final seul ne suffit pas pour distinguer les prolongations. Ces résultats et les scores introuvables après trois jours sont signalés pour vérification. Ne pas créditer un résultat ambigu.

## Exploitation

- L’administration permet de choisir les compétitions et de demander une actualisation au prochain cycle. La permission requise est `admin.settings.manage`. Désactiver une ligue ferme ses nouvelles sélections. Les résultats en attente restent suivis.
- Les saisons sont recherchées chaque jour et les calendriers toutes les six heures. Les tours ajoutés par le fournisseur sont intégrés au prochain relevé. Les dates de filtre correspondent à Libreville. Les relevés sont horodatés en UTC.
- Les limites configurées par défaut sont de 100 appels par jour et 500 crédits par mois. Les compteurs locaux comptent les tentatives et réservent 35 % du budget quotidien aux résultats. Le suivi groupe jusqu’à 20 rencontres par requête. Avec 100 appels par jour, deux contrôles d’une même rencontre sont espacés d’environ 18 minutes pendant le match. Avec un quota suffisant, le délai cible descend à une minute.
- Les recherches de cotes API-Football portent sur les trois prochaines heures, sur 24 heures dès 500 appels par jour et sur sept jours dès 2 000 appels. À l’import, les cotes de plus de 15 minutes sont exclues par défaut, selon `BETLAB_ODDS_STALENESS_MAX_MINUTES`. Une couverture incomplète ou une source lente peut laisser des matchs sans cote. Seules les sélections prises en charge par le moteur de règlement sont proposées. La source complémentaire exige les mêmes équipes normalisées dans le même ordre et la même heure UTC.
- Le coup d’envoi ferme la validation. Les résultats des marchés standards utilisent le score à 90 minutes, arrêts de jeu compris. Les reports et interruptions restent en attente. Les annulations, forfaits et décisions administratives neutralisent la sélection. Une correction de score après validation du résultat est signalée dans l’administration pour examen manuel. Le solde ne change pas automatiquement une seconde fois.
- Les tests d’intégration utilisent des réponses HTTP simulées et une base de tests dédiée. Lancer `php vendor/bin/phpunit tests/Feature/SportsTest.php` depuis backend.
