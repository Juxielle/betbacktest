# Registre des Règles de Gestion — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Portée** : Règles impératives `RG-001` à `RG-064` applicables au Backend, Web et Mobile  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Convention de lecture

Chaque règle de gestion possède un identifiant unique (`RG-XXX`), un domaine de rattachement, un niveau de criticité (`BLOQUANTE` ou `MAJEURE`) et un énoncé vérifiable par des tests automatisés (unitaires, intégration ou E2E).

---

## 2. Règles Non-Gambling, Juridique & Configuration (`RG-001` à `RG-007`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-001** | BLOQUANTE | **Zéro argent réel dans la simulation** : Aucun dépôt d'argent réel pour parier, aucun retrait, aucun transfert P2P et aucune conversion d'unités virtuelles en monnaie fiduciaire ou crypto-actif ne peuvent exister sur la plateforme. |
| **RG-002** | BLOQUANTE | **Séparation abonnement / capital virtuel** : Un paiement SaaS ne peut jamais acheter, créditer ou recharger du capital virtuel. Les abonnements débloquent uniquement des fonctionnalités logicielles et des quotas techniques. |
| **RG-003** | BLOQUANTE | **Zéro dotation monétaire en V1** : Les challenges et la gamification ne distribuent aucune récompense monétaire ni bon d'achat convertible. |
| **RG-004** | MAJEURE | **Acceptation légale versionnée** : Tout nouvel utilisateur doit accepter explicitement les CGU et le disclaimer non-gambling ; la date UTC et la version du texte accepté (`legal_disclaimer_version`) sont persistées. |
| **RG-005** | MAJEURE | **Mention obligatoire sur les résultats** : Tout écran de backtest, de simulation et tout export CSV/PDF doit afficher l'avertissement indiquant que les performances passées virtuelles ne garantissent pas les résultats futurs. |
| **RG-006** | MAJEURE | **Nom de produit configurable** : Le nom de l'application (`BETLAB` par défaut) est systématiquement résolu depuis `config/betlab.php` (`BETLAB_APP_NAME`) et jamais codé en dur. |
| **RG-007** | BLOQUANTE | **Horodatage UTC universel** : Toutes les dates et heures stockées en base de données, échangées via l'API et utilisées dans les comparaisons métier (coup d'envoi, snapshots, backtests) sont exprimées en `UTC` (format ISO 8601). La conversion en fuseau local s'effectue exclusivement à l'affichage client. |

---

## 3. Règles de Précision Numérique & Devises (`RG-008` à `RG-012`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-008** | BLOQUANTE | **Interdiction absolue de `FLOAT`/`DOUBLE` pour la finance et les cotes** : Tous les montants virtuels (soldes, mises, gains, profits) sont stockés en `DECIMAL(15,2)` ; toutes les cotes, probabilités et pourcentages KPI sont stockés en `DECIMAL(10,4)`. Les calculs PHP utilisent `bcmath` (ou une librairie décimale exacte) avec arrondi explicite `ROUND_HALF_UP`. |
| **RG-009** | BLOQUANTE | **Devises supportées sans FX implicite** : Les devises d'affichage initiales sont `EUR`, `XAF`, `USD`. Chaque portefeuille possède une unique devise immuable après création. Aucune conversion automatique de taux de change (FX) n'est jamais effectuée entre deux portefeuilles de devises différentes. |
| **RG-010** | MAJEURE | **Agrégations multi-portefeuilles** : Les tableaux de bord consolidés n'additionnent jamais des montants de devises hétérogènes (`EUR` + `XAF`) ; ils affichent soit une vue filtrée par devise, soit des indicateurs adimensionnels (Yield %, ROI %, Win Rate %, Drawdown %). |
| **RG-011** | MAJEURE | **Bornes de cotes valides** : Une cote sportive valide doit être strictement supérieure à `1.0000` (sauf pour une sélection `void` ramenée contractuellement à `1.0000` lors du règlement d'un combiné). Toute cote `<= 1.0000` issue d'un fournisseur est rejetée à l'ingestion. |
| **RG-012** | MAJEURE | **Internationalisation native** : Les langues initiales sont `fr` et `en`. Tous les messages de validation API, notifications, libellés de marchés et avertissements analytiques doivent être localisés selon la préférence utilisateur ou l'en-tête `Accept-Language`. |

---

## 4. Règles de Bankroll & Grand Livre Immuable (`RG-013` à `RG-022`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-013** | BLOQUANTE | **Grand livre immuable (`portfolio_transactions`)** : Aucune ligne de `portfolio_transactions` ne peut être modifiée (`UPDATE`) ni supprimée (`DELETE`) en production. Toute correction passe par une nouvelle écriture compensatoire. |
| **RG-014** | BLOQUANTE | **Aucune mutation de solde hors ledger** : Le solde d'un portefeuille ne peut jamais être modifié directement sans création simultanée et atomique d'une ligne correspondante dans `portfolio_transactions` au sein de la même transaction SQL. |
| **RG-015** | BLOQUANTE | **Verrouillage pessimiste anti-concurrence** : Toute opération affectant le solde d'un portefeuille (validation de ticket, annulation, règlement, ajustement) doit s'exécuter dans une transaction SQL avec `SELECT ... FOR UPDATE` sur le portefeuille concerné afin d'éliminer les *race conditions* et doubles dépenses. |
| **RG-016** | BLOQUANTE | **Reproductibilité exacte du solde** : À tout instant, le solde disponible d'un portefeuille doit être strictement égal à la somme algébrique exacte de ses écritures dans `portfolio_transactions`. |
| **RG-017** | BLOQUANTE | **Types de transactions autorisés** : Le champ `type` de `portfolio_transactions` est strictement contraint à l'énumération : `initial_capital`, `stake_lock`, `stake_release`, `virtual_win`, `virtual_loss`, `virtual_refund`, `admin_adjustment`. |
| **RG-018** | BLOQUANTE | **Solde disponible non négatif** : Une mise (`stake_lock`) est rejetée si `stake > portfolio.available_balance`. Le solde virtuel disponible ne peut jamais devenir négatif suite à un placement de ticket. |
| **RG-019** | MAJEURE | **Capital initial strictement positif** : Lors de la création d'un portefeuille standard, le capital initial virtuel doit être `> 0.00` (plafonné par une borne raisonnable configurable, ex. `100 000 000.00`). |
| **RG-020** | MAJEURE | **6 méthodes de mise supportées** : Les méthodes valides sont `fixed`, `percentage`, `proportional`, `flat`, `fractional_kelly`, `custom`. Chaque calcul de mise est borné par `[min_stake, min(max_stake, available_balance)]`. |
| **RG-021** | MAJEURE | **Sécurité Kelly fractionné** : En mode `fractional_kelly`, la fraction $f$ est plafonnée (par défaut $0 < f \le 0.50$, recommandé $0.25$) et si l'espérance mathématique est négative ou nulle ($p \times o \le 1$), la mise calculée est obligatoirement `0.00` (pas de pari). |
| **RG-022** | MAJEURE | **Traçabilité des ajustements admin** : Toute écriture `admin_adjustment` requiert un `actor_id` (`admin`/`super_admin`), un motif textuel non vide et génère simultanément une entrée dans `audit_logs`. |

---

## 5. Règles de Simulation, Tickets & Règlement (`RG-023` à `RG-035`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-023** | BLOQUANTE | **Contrôle pré-match souverain côté serveur** : Un ticket ne peut être validé que si, pour **chaque** sélection du ticket, l'horodatage serveur de réception vérifie strictement `server_received_at < match.kickoff_at` (avec éventuelle marge de sécurité configurable en secondes). L'horloge du téléphone client n'est jamais fiable. |
| **RG-024** | BLOQUANTE | **Capture immuable des cotes** : À l'instant de la validation, chaque sélection fige l'`odds_snapshot_id` et la valeur numérique exacte `locked_odds` (`DECIMAL(10,4)`). Les variations ultérieures des cotes du marché n'affectent jamais un ticket déjà validé. |
| **RG-025** | BLOQUANTE | **Idempotence de validation** : Toute requête de validation de ticket doit porter une `idempotency_key` (UUID). Une seconde requête avec la même clé pour le même utilisateur renvoie le ticket existant sans créer de doublon ni double débit. |
| **RG-026** | BLOQUANTE | **Cohérence d'un ticket combiné** : Un ticket `combined` doit contenir au moins 2 sélections portant sur des matchs distincts (sauf marchés explicitement déclarés compatibles à l'avenir ; en V1 : 1 sélection maximum par match dans un combiné afin d'éviter les corrélations illicites). |
| **RG-027** | BLOQUANTE | **Cote totale d'un combiné** : La cote totale d'un combiné est le produit exact des cotes figées de ses sélections : $O_{\text{total}} = \prod_{k=1}^{n} o_k$, stockée en `DECIMAL(10,4)`. |
| **RG-028** | BLOQUANTE | **Règle des sélections `void` sur combiné** : Si une sélection d'un combiné est déclarée `void` (match annulé/reporté), sa cote effective de règlement devient `1.0000` et le gain potentiel est recalculé sur le produit des sélections restantes. |
| **RG-029** | BLOQUANTE | **Règle du combiné intégralement `void`** : Si **toutes** les sélections d'un ticket (simple ou combiné) sont `void`, le ticket passe au statut `refunded` et la mise initiale est intégralement restituée via `virtual_refund`. |
| **RG-030** | BLOQUANTE | **Règle de perte immédiate sur combiné** : Dès qu'**au moins une** sélection d'un combiné est évaluée `lost`, le ticket combiné entier est définitivement `lost`, même si d'autres matchs sont encore `pending` ou `void`. |
| **RG-031** | BLOQUANTE | **Règle de gain sur combiné** : Un ticket combiné passe à `won` uniquement lorsque toutes ses sélections sont réglées, qu'aucune n'est `lost`, et qu'au moins une sélection est `won`. Le payout brut vaut `stake * effective_combined_odds`. |
| **RG-032** | BLOQUANTE | **Évaluation par stratégie de marché** : Le règlement de chaque sélection délègue obligatoirement à une implémentation de `MarketRuleInterface` (ex. `OneXTwoRule`, `OverGoalsRule`, `BttsRule`). Aucune logique de règlement de marché n'est dupliquée dans les contrôleurs. |
| **RG-033** | MAJEURE | **Temps réglementaire par défaut** : Sauf mention explicite contraire sur un marché futur, les 9 marchés Football initiaux s'évaluent sur le score officiel à la fin du temps réglementaire (90 minutes + temps additionnel, hors prolongations et tirs au but). |
| **RG-034** | BLOQUANTE | **Règlement idempotent et versionné** : Chaque règlement ou re-règlement d'un ticket crée un enregistrement horodaté dans `ticket_settlements`. Un ticket déjà réglé sur la même version de résultat ne peut être payé une deuxième fois. |
| **RG-035** | BLOQUANTE | **Machine à états stricte** : Les transitions de statut d'un ticket (`draft`, `pending_sync`, `validated`, `pending`, `won`, `lost`, `refunded`, `cancelled`, `expired`) doivent respecter le graphe autorisé. Aucune transition arbitraire (ex. `lost` → `draft`) n'est permise. |

---

## 6. Règles Stratégies & Backtesting Anti-Biais (`RG-036` à `RG-046`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-036** | BLOQUANTE | **Interdiction de SQL/Code arbitraire** : Une stratégie s'exprime uniquement via des groupes logiques (`strategy_condition_groups` avec `AND`/`OR`) et des conditions structurées (`strategy_conditions` avec `eq`, `neq`, `gt`, `lt`, `gte`, `lte`, `between`, `contains`) sur une liste blanche de métriques connues. Aucune expression `eval()`, ni fragment SQL utilisateur n'est jamais exécuté. |
| **RG-037** | BLOQUANTE | **Zéro *look-ahead bias* (Point-in-Time strict)** : Lors d'un backtest sur un match $M$ ayant lieu à $t_0 = \text{kickoff\_at}$, le moteur ne peut utiliser que les matchs terminés strictement avant $t_0$ ($\text{finished\_at} < t_0$) et les classements/statistiques reconstruits à l'instant $t_0$. Toute information future est strictement inaccessible. |
| **RG-038** | BLOQUANTE | **Cotes historiques pré-match strictes** : Un backtest ne peut sélectionner qu'un snapshot de cotes vérifiant `odds_snapshot.captured_at < match.kickoff_at`. En l'absence de cote pré-match valide, le match est ignoré et comptabilisé dans `missing_odds_count` (jamais remplacé par une cote inventée). |
| **RG-039** | BLOQUANTE | **Immutabilité de la définition backtestée** : Au démarrage d'un `backtest_run`, un snapshot JSON immuable de la stratégie (version, conditions, méthode de mise) et des paramètres du run est enregistré afin que le résultat reste auditable et reproductible même si la stratégie est éditée ultérieurement. |
| **RG-040** | MAJEURE | **Avertissement taille d'échantillon minimale** : Si un backtest produit moins de `min_sample_size` paris décidés (valeur par défaut : `30`, configurable), le rapport doit lever un avertissement explicite `LOW_SAMPLE_SIZE` signalant une faible significativité statistique. |
| **RG-041** | MAJEURE | **Détection de biais & overfitting** : Lorsque le mode *train/validation* ou *walk-forward* est actif, si l'écart de Yield entre *in-sample* et *out-of-sample* dépasse un seuil configuré (ex. chute > 50 % ou Yield *out-of-sample* négatif malgré *in-sample* positif), le rapport émet un avertissement `OVERFITTING_RISK`. |
| **RG-042** | MAJEURE | **Transparence des données manquantes** : Tout rapport de backtest doit indiquer explicitement le nombre de matchs évalués, le nombre de matchs écartés faute de cotes pré-match (`missing_odds_count`), le nombre de paris simulés et la répartition par `data_origin`. |
| **RG-043** | BLOQUANTE | **Exécution asynchrone obligatoire** : Tout backtest s'exécute de manière asynchrone via Laravel Queue + Redis (`queued` → `running` → `completed` / `failed` / `cancelled`). Aucune exécution synchrone dans un cycle HTTP n'est autorisée. |
| **RG-044** | MAJEURE | **Remboursement de quota en cas d'échec technique** : Si un backtest échoue pour cause interne (`failed`) sans faute utilisateur, le crédit de quota mensuel consommé est automatiquement restitué. |
| **RG-045** | MAJEURE | **Exclusion des remboursements du Win Rate et du Yield** : Dans tous les calculs KPI (portefeuilles et backtests), `decided_bets = won_bets + lost_bets` et `effective_staked = sum(stake_won + stake_lost)`. Les paris `refunded` / `cancelled` / `void` ne gonflent ni le dénominateur du Win Rate ni le volume risqué du Yield (ils restent suivis séparément dans `refunded_bets` et `total_staked_all`). |
| **RG-046** | MAJEURE | **Division par zéro maîtrisée** : Si `decided_bets = 0` ou `effective_staked = 0` ou `initial_capital = 0` ou `peak_equity = 0`, le KPI correspondant retourne `null` (affiché `N/A` ou `0.00%` selon convention documentée dans `calcul-indicateurs.md`), jamais d'erreur `DivisionByZeroError` ni de valeur `NaN`/`Infinity`. |

---

## 7. Règles Données Sportives & Origine (`RG-047` à `RG-050`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-047** | BLOQUANTE | **Classification `data_origin` obligatoire** : Tout match, statistique ou snapshot de cote porte une valeur d'énumération `data_origin` parmi `verified_historical`, `live_provider`, `synthetic_dev`, `unavailable`. |
| **RG-048** | BLOQUANTE | **Étanchéité des données synthétiques** : Les données `synthetic_dev` sont strictement interdites en environnement de production (`APP_ENV=production`) et ne peuvent jamais être présentées comme des données sportives réelles. En environnement de développement/staging, un bandeau visuel permanent signale leur nature synthétique. |
| **RG-049** | MAJEURE | **Déduplication multi-fournisseurs** : Les entités sportives (compétitions, équipes, matchs) maintiennent une table de correspondance externe (`provider`, `external_id`) afin d'éviter toute création de doublons lors des synchronisations répétées ou multi-sources. |
| **RG-050** | MAJEURE | **Abstraction des fournisseurs** : Aucun service métier ne peut appeler directement un SDK ou endpoint tiers. Tous les accès passent par `SportsDataProviderInterface`, `OddsProviderInterface` et `ResultsProviderInterface`. |

---

## 8. Règles RBAC, Abonnements & Quotas (`RG-051` à `RG-056`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-051** | BLOQUANTE | **Contrôle serveur systématique des droits** : Chaque action protégée vérifie côté serveur l'intersection `Permissions RBAC ∩ Fonctionnalités/Quotas du plan actif`. |
| **RG-052** | BLOQUANTE | **Plans et quotas pilotés par la base de données** : Aucun tarif, quota numérique ou liste de fonctionnalités par plan ne doit être codé en dur dans le code applicatif ; tout provient de `plans` et `plan_features`. |
| **RG-053** | BLOQUANTE | **Vérification cryptographique des webhooks PSP** : Tout webhook de paiement (Stripe ou autre PSP) est rejeté (`401`) si sa signature HMAC/cryptographique est invalide ou expirée, et dédupliqué via `provider_event_id`. |
| **RG-054** | MAJEURE | **Non-destruction lors d'un downgrade** : Lorsqu'un utilisateur rétrograde vers un plan aux quotas inférieurs, ses ressources excédentaires (portefeuilles, stratégies) passent en lecture seule mais ne sont jamais supprimées automatiquement. |
| **RG-055** | MAJEURE | **Période de grâce sur échec de paiement** : Un échec de renouvellement fait passer l'abonnement en `past_due` pendant une période de grâce configurable (ex. 7 jours) avec relances automatiques avant rétrogradation effective en `free`. |
| **RG-056** | BLOQUANTE | **Isolation stricte des données utilisateur** : Un utilisateur de rôle `user` ne peut accéder qu'à ses propres portefeuilles, tickets, stratégies, backtests, notifications et factures. |

---

## 9. Règles Synchronisation Mobile Offline-First (`RG-057` à `RG-060`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-057** | BLOQUANTE | **Autorité finale du serveur** : Un ticket créé hors ligne sur mobile reste au statut `pending_sync` jusqu'à validation explicite par le serveur. Le client mobile ne peut jamais passer un ticket à `validated`, `won` ou `lost` unilatéralement. |
| **RG-058** | BLOQUANTE | **Rejet pré-match sur synchronisation tardive** : Si un ticket `pending_sync` arrive sur le serveur après le coup d'envoi d'au moins un match (`server_received_at >= match.kickoff_at`), il est obligatoirement rejeté avec le statut `expired` et une notification explicite est renvoyée à l'utilisateur. |
| **RG-059** | MAJEURE | **Tolérance de variation de cote à la sync** : Si la cote serveur au moment de la synchronisation diffère de la cote mise en cache au moment de la saisie hors ligne, le serveur applique la préférence utilisateur (`reject_on_drop`, `accept_higher_only`, `accept_within_tolerance`, `accept_any`) et signale tout conflit. |
| **RG-060** | MAJEURE | **Synchronisation idempotente par lot** : Chaque élément de la file `outbox` mobile porte un `client_mutation_id` (UUID) permettant de rejouer le push sans effet de bord en cas de coupure réseau en plein transfert. |

---

## 10. Règles Gamification & Sécurité Transversale (`RG-061` à `RG-064`)

| Code | Criticité | Énoncé de la règle |
| :--- | :---: | :--- |
| **RG-061** | BLOQUANTE | **Équité des challenges** : Tous les participants d'un même challenge reçoivent un portefeuille dédié strictement identique (même capital initial virtuel, même période, mêmes compétitions/marchés éligibles). Les tickets placés sur des portefeuilles personnels ne comptent jamais dans un challenge. |
| **RG-062** | MAJEURE | **Seuil anti-chance dans les classements** : Un participant n'apparaît dans le classement officiel d'un challenge qu'après avoir atteint le nombre minimal de paris décidés configuré pour le challenge (ex. `10` paris hebdo, `25` paris mensuel). |
| **RG-063** | BLOQUANTE | **Journal d'audit immuable** : Toutes les actions sensibles (admin, re-règlement, ajustement ledger, modification de plan, suspension de compte) sont inscrites dans `audit_logs` en écriture seule (aucun `UPDATE`/`DELETE` autorisé). |
| **RG-064** | BLOQUANTE | **Protection des endpoints sensibles** : Les endpoints d'authentification, de validation de ticket, de lancement de backtest et de webhooks appliquent un *rate limiting* dédié, une validation stricte des entrées (FormRequest) et une journalisation sécurisée sans jamais exposer de secrets, tokens ou données bancaires dans les logs. |
