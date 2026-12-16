# Architecture Backend — Laravel 12 Monolithe Modulaire

> **Stack** : PHP 8.3 (strict types) · Laravel 12 · MySQL 8 · Redis 7 · Laravel Sanctum · Laravel Queues & Scheduler · L5-Swagger (OpenAPI 3.1)  
> **Répertoire racine** : `backend/`

---

## 1. Organisation du Monolithe Modulaire

Le backend abandonne le découpage classique par type de fichier à plat au profit d'un découpage vertical par **Domaine Métier** dans `backend/app/Domains/`, complété par un noyau partagé minimal dans `backend/app/Shared/`.

```text
backend/
├── app/
│   ├── Console/                     # Commandes Artisan & Kernel / Schedule definitions
│   ├── Domains/
│   │   ├── Identity/
│   │   ├── Subscription/
│   │   ├── Sports/
│   │   ├── Odds/
│   │   ├── Bankroll/
│   │   ├── Simulation/
│   │   ├── Strategy/
│   │   ├── Backtesting/
│   │   ├── Gamification/
│   │   ├── Synchronization/
│   │   └── Administration/
│   ├── Http/
│   │   └── Middleware/              # CorrelationId, EnforceQuota, EnsureRole, ForceJson, Idempotency
│   ├── Providers/                   # AppServiceProvider, DomainBindingServiceProvider, RateLimitProvider
│   └── Shared/
│       ├── Contracts/               # Interfaces transverses (ClockInterface, Money, Paginator)
│       ├── DTOs/                    # BaseDTO, PaginationDTO, ApiErrorDTO
│       ├── Enums/                   # DataOriginEnum, CurrencyCodeEnum, SortDirectionEnum
│       ├── Exceptions/              # DomainException, InsufficientVirtualBalanceException, KickoffPassedException
│       ├── Support/                 # DecimalMath (wrapper bcmath), UuidGenerator
│       └── Traits/                  # HasUuid, Auditable
├── config/
│   └── betlab.php                   # Configuration centralisee (nom de marque, regles de cutoff, quotas par defaut)
├── database/
│   ├── factories/
│   ├── migrations/
│   └── seeders/                     # CoreSeeder (prod-safe) & SyntheticDevSeeder (bloque en prod)
├── routes/
│   ├── api.php                      # Prefix /api/v1 + chargement des routes par domaine
│   └── domains/                     # identity.php, sports.php, simulation.php, backtesting.php, sync.php, admin.php...
└── tests/
    ├── Unit/Domains/
    ├── Feature/Api/V1/
    └── Architecture/                # Tests Pest/PHPUnit verifiant les regles de dependances entre domaines
```

### 1.1 Structure Interne Standard d'un Domaine

Chaque domaine sous `app/Domains/<Domain>/` respecte une arborescence homogène :

```text
app/Domains/Simulation/
├── Actions/                         # Cas d'usage unitaires transactionnels (PlaceVirtualTicketAction, SettleMatchTicketsAction)
├── Contracts/                       # Interfaces de services & repositories exposes aux autres domaines
├── DTOs/                            # Objets de transfert immuables (readonly class CreateTicketData)
├── Enums/                           # PHP 8.3 Backed Enums (TicketType, TicketStatus, SelectionResult)
├── Events/                          # Domain Events (TicketPlaced, TicketSettled, TicketRejectedOnSync)
├── Exceptions/                      # Exceptions metier specifiques au domaine
├── Http/
│   ├── Controllers/                 # Thin Controllers (orchestration HTTP uniquement)
│   ├── Requests/                    # FormRequests (validation de format + autorisation initiale)
│   └── Resources/                   # API Resources (serialisation JSON contractuelle)
├── Jobs/                            # Jobs asynchrones (ProcessMatchSettlementJob)
├── Listeners/                       # Reactions aux events d'autres domaines (OnMatchFinishedSettleTickets)
├── Models/                          # Modeles Eloquent (casts stricts, relations, scopes — sans logique metier lourde)
├── Policies/                        # Policies d'autorisation RBAC + ownership
├── Providers/                       # ServiceProvider du domaine (bindings d'interfaces)
└── Services/                        # Services metier (OddsCombinationCalculator, KickoffGuardService, SettlementEngine)
```

---

## 2. Responsabilités des Couches et Flux de Requête

```mermaid
classDiagram
    class HttpController {
        +store(CreateTicketRequest request) JsonResponse
    }
    class FormRequest {
        +authorize() bool
        +rules() array
        +toDto() CreateTicketData
    }
    class Policy {
        +create(User user, Portfolio portfolio) bool
    }
    class PlaceVirtualTicketAction {
        -BankrollLedgerContract bankroll
        -KickoffGuardService kickoffGuard
        -OddsSnapshotReader oddsReader
        +execute(User user, CreateTicketData dto) BettingTicket
    }
    class BettingTicket {
        +string uuid
        +string stake_amount
        +TicketStatus status
    }
    class TicketResource {
        +toArray(Request request) array
    }
    class DomainEvent {
        <<TicketPlaced>>
        +BettingTicket ticket
    }

    HttpController --> FormRequest : valide & transforme
    HttpController --> Policy : autorise
    HttpController --> PlaceVirtualTicketAction : delegue
    PlaceVirtualTicketAction --> BettingTicket : persiste en transaction ACID
    PlaceVirtualTicketAction ..> DomainEvent : dispatche apres commit
    HttpController --> TicketResource : serialise reponse HTTP 201
```

### 2.1 Règles Strictes par Couche

| Couche | Autorisé | Interdit |
|---|---|---|
| **Controller** | Appeler un `FormRequest`, vérifier une `Policy`, invoquer une `Action` ou un `Service` de lecture, retourner une `ApiResource` avec le bon code HTTP. | Requêtes SQL brutes, calculs financiers, gestion manuelle de transactions, manipulation directe de modèles d'autres domaines. |
| **FormRequest** | Validation structurelle des entrées (types, formats, UUID, bornes), conversion vers un `DTO` typé (`toDto()`). | Appels externes, logique de calcul de solde ou de règlement. |
| **Action / Service** | Orchestration métier, transactions `DB::transaction()`, verrous pessimistes `lockForUpdate()`, calculs `DecimalMath`, émission d'événements `DB::afterCommit()`. | Accès à `request()`, retour de `JsonResponse` ou de vues. |
| **Model Eloquent** | Relations, casts stricts (Enums, `decimal:2`, `decimal:4`, `datetime`), scopes de requête réutilisables, constantes de table. | Appels HTTP externes, dispatch de jobs dans des hooks obscurs, logique d'orchestration multi-domaines. |
| **API Resource** | Formatage JSON déterministe, exposition de `uuid` (jamais d'ID auto-incrémenté sensible si non requis), formatage ISO 8601 UTC. | Mutations en base de données, requêtes N+1 non préchargées. |

---

## 3. Règles de Dépendances Entre Domaines

Afin d'éviter un monolithe « plat de spaghettis », les dépendances entre domaines suivent un **graphe acyclique dirigé (DAG)** vérifié automatiquement en CI :

1. **Communication synchrone** : Un domaine A ne peut appeler le domaine B que via ses **Contracts** (`App\Domains\B\Contracts\*`) et ses **DTOs** (`App\Domains\B\DTOs\*`), jamais en instanciant directement un service interne ou en modifiant directement les tables d'un autre domaine.
2. **Communication asynchrone / découplée** : Les effets de bord transverses passent par des **Domain Events** dispatchés après commit (`DB::afterCommit()`). Exemple :
   - `Sports\Events\MatchFinished` → écouté par `Simulation\Listeners\QueueMatchSettlementListener` et `Gamification\Listeners\EvaluateChallengeProgressListener`.
   - `Simulation\Events\TicketSettled` → écouté par `Gamification\Listeners\CheckBadgesListener` et `Administration\Listeners\RecordUserActivityListener`.
3. **Hiérarchie des dépendances autorisées** :
   - **Noyau** : `Shared` (aucune dépendance vers un domaine).
   - **Socle** : `Identity`, `Subscription` (dépend de `Identity`).
   - **Données Référentielles** : `Sports`, `Odds` (dépend de `Sports`).
   - **Cœur Métier** : `Bankroll` (dépend de `Identity`), `Simulation` (dépend de `Bankroll`, `Sports`, `Odds`, `Subscription`), `Strategy` (dépend de `Identity`, `Sports`, `Odds`, `Subscription`), `Backtesting` (dépend de `Strategy`, `Sports`, `Odds`, `Subscription`).
   - **Orchestration & Transverse** : `Synchronization` (invoque les `Actions` exposées par `Simulation`, `Bankroll`, `Strategy`, `Identity`), `Gamification` (écoute les events des domaines métier), `Administration` (lecture transverse via contrats d'audit/reporting).

---

## 4. Interfaces de Fournisseurs Externes (Ports & Adapters)

Aucune implémentation tierce n'est couplée au code métier. Chaque fournisseur externe est abstrait derrière une interface dans `Contracts/` et configuré via `config/betlab.php` :

| Domaine | Interface (Port) | Implémentations (Adapters) |
|---|---|---|
| `Sports` | `SportsDataProviderInterface` | `ApiFootballSportsAdapter`, `SportradarSportsAdapter`, `NullSyntheticSportsAdapter` (dev/tests uniquement) |
| `Odds` | `OddsDataProviderInterface` | `TheOddsApiAdapter`, `HistoricalCsvOddsAdapter`, `NullSyntheticOddsAdapter` (dev/tests uniquement) |
| `Subscription` | `PaymentGatewayInterface` | `StripePaymentAdapter`, `FakePaymentAdapter` (tests uniquement) |
| `Administration` | `NotificationChannelInterface` | `MailNotificationAdapter`, `FcmPushAdapter` |

### Garanties sur les Adapters
- **Timeout & Circuit Breaker** : Timeout HTTP strict (5–15 s), backoff exponentiel, journalisation systématique dans `data_provider_sync_logs` avec payload d'erreur sanitizé.
- **Marquage `data_origin`** : Chaque adapter renseigne obligatoirement `DataOriginEnum` (`live_provider`, `verified_historical`, `synthetic_dev`, `manual_admin`).
- **Normalisation** : L'adapter mappe les identifiants externes (`external_id` + `provider_code`) vers les entités canoniques BETLAB de manière idempotente (`upsert`).

---

## 5. Gestion de la Précision Arithmétique et de la Concurrence

### 5.1 Arithmétique Décimale (`App\Shared\Support\DecimalMath`)
- Toutes les valeurs `DECIMAL(15,2)` (montants virtuels) et `DECIMAL(10,4)` (cotes, ROI, Yield, Drawdown) sont manipulées en PHP sous forme de `string` numériques via `bcadd`, `bcsub`, `bcmul`, `bcdiv` avec arrondi `ROUND_HALF_UP` explicite.
- Les opérations financières de bankroll utilisent un **ledger en ajout seul** (`portfolio_transactions`) où chaque ligne stocke `balance_before`, `amount` (signé) et `balance_after`.

### 5.2 Verrous de Concurrence
- **Placement de ticket (`PlaceVirtualTicketAction`)** : Acquisition d'un verrou pessimiste `SELECT ... FROM portfolios WHERE id = ? FOR UPDATE` à l'intérieur d'une transaction MySQL, garantissant qu'aucune double dépense simultanée (ex. Web + Mobile en parallèle) ne peut rendre `current_balance < 0`.
- **Règlement d'un match (`SettleMatchTicketsAction`)** : Verrou distribué Redis (`Cache::lock("settlement:match:{$matchId}", 120)`) combiné à un statut idempotent sur `betting_tickets` (`status = 'OPEN'` vérifié sous `FOR UPDATE`) pour garantir qu'un ticket n'est jamais réglé deux fois.
- **Synchronisation mobile (`ProcessSyncOperationAction`)** : Contrainte `UNIQUE (user_id, client_uuid)` + verrou Redis par `idempotency_key` pour rendre chaque rejeu réseau parfaitement idempotent.

---

## 6. Moteur de Backtesting Point-in-Time

Le domaine `Backtesting` exécute les simulations historiques dans des jobs dédiés sur la file `backtesting` :

1. **Création du `strategy_run`** : L'API vérifie le quota mensuel d'abonnement (`EnforceQuota`), fige un snapshot JSON immuable des règles de la stratégie (`strategy_snapshot_json`) et des paramètres de simulation (`parameters_json`), crée un `strategy_run` au statut `QUEUED` et retourne `202 Accepted`.
2. **Traitement chronologique strict (Zéro Look-Ahead Bias)** :
   - Les matchs éligibles sont parcourus par ordre strictement croissant de `kickoff_at ASC, id ASC`.
   - Pour chaque match $m$ à l'instant $t_m = \text{kickoff\_at}$, seules les statistiques d'équipes issues de matchs ayant `finished_at < t_m` et le dernier `odds_snapshot` ayant `collected_at <= t_m` sont visibles par l'évaluateur de conditions.
3. **Gestion mémoire par curseur** : Lecture par lots (`chunk` / curseur MySQL) sur un Read Replica (en production) et insertion par lots (`insert` de 500 lignes) dans `backtest_bets`.
4. **Mode Walk-Forward (plans `PRO`/`ELITE`/`ENTERPRISE`)** : Découpage automatique de la période en fenêtres glissantes *In-Sample* / *Out-of-Sample* avec stockage des métriques par fenêtre dans `backtest_results.walk_forward_metrics_json`.
5. **Annulation & Timeout** : Vérification périodique d'un drapeau d'annulation Redis permettant d'interrompre proprement un run long et de le passer au statut `CANCELLED`.

---

## 7. Planificateur (Laravel Scheduler) et Tâches Récurrentes

| Tâche Planifiée | Fréquence | File Redis | Rôle |
|---|---|---|---|
| `sports:sync-upcoming` | Toutes les 15 min | `sync` | Rafraîchit le calendrier des matchs à venir et les changements de statut (`SCHEDULED` → `LIVE` → `FINISHED`). |
| `odds:sync-snapshots` | Toutes les 10 min | `sync` | Ingère de nouveaux `odds_snapshots` pré-match pour les matchs dans la fenêtre J+7. |
| `simulation:settle-finished` | Toutes les 2 min | `settlement` | Détecte les matchs `FINISHED` ayant des `ticket_selections` en `PENDING` et lance le règlement. |
| `simulation:expire-overdue` | Toutes les 5 min | `settlement` | Marque `EXPIRED` les tickets en attente de validation ayant dépassé le cutoff. |
| `subscription:sync-expirations` | Toutes les heures | `default` | Vérifie les abonnements arrivés à échéance (`ends_at < NOW()`) et réapplique les quotas `FREE`. |
| `gamification:refresh-challenges` | Toutes les 30 min | `default` | Recalcule les classements des challenges actifs et clôture les challenges expirés. |
| `system:prune-sync-logs` | Quotidien (03:00 UTC) | `default` | Purge/archive les `sync_logs` et `payment_webhooks` anciens selon la politique de rétention. |

---

## 8. Configuration Centralisée (`config/betlab.php`)

```php
<?php

return [
    'app_name' => env('BETLAB_APP_NAME', 'BETLAB'),
    'virtual_only_mode' => true, // Hard-enforced, jamais desactivable
    'default_currency' => env('BETLAB_DEFAULT_CURRENCY', 'VCRED'),
    'default_initial_bankroll' => '1000.00',
    'simulation' => [
        'prematch_cutoff_seconds' => (int) env('BETLAB_PREMATCH_CUTOFF_SECONDS', 0),
        'max_selections_per_ticket' => 20,
        'min_stake' => '1.00',
        'max_stake_percent_default' => '10.0000',
    ],
    'backtesting' => [
        'chunk_size' => 500,
        'max_execution_seconds' => 300,
        'default_queue' => 'backtesting',
    ],
    'providers' => [
        'sports' => env('BETLAB_SPORTS_PROVIDER', 'null_synthetic'),
        'odds' => env('BETLAB_ODDS_PROVIDER', 'null_synthetic'),
        'payment' => env('BETLAB_PAYMENT_PROVIDER', 'stripe'),
    ],
];
```

---

## 9. Documentation OpenAPI & Qualité Automatisée

- **OpenAPI 3.1** : Généré automatiquement via `darkaonline/l5-swagger` (attributs PHP 8 sur les contrôleurs/DTOs) et publié sur `/api/documentation` (restreint hors production ou authentifié admin).
- **Contrat d'erreur unifié** : Toutes les erreurs API suivent le format structuré `{ "error": { "code": "...", "message": "...", "details": {...}, "correlation_id": "..." } }`.
- **Tests d'architecture** : Suite automatisée vérifiant qu'aucun `Controller` n'importe un `Model` d'un autre domaine, que tous les fichiers PHP déclarent `declare(strict_types=1);` et qu'aucune colonne financière n'utilise `float`.
