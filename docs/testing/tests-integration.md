# Plan de Tests d'Intégration (API, Web & Mobile) — BETLAB

> **Objectif** : Valider l'interaction réelle entre contrôleurs HTTP, middlewares (Sanctum, RBAC, Quotas, Rate Limit), services métier, MySQL 8, Redis, files de jobs (`Queue`), webhooks de paiement, interface Web (React + MSW) et client Mobile (Flutter + Drift SQLite).

---

## 1. Architecture des Suites de Tests d'Intégration Backend (`/api/v1/*`)

Tous les tests d'intégration Backend s'exécutent contre **MySQL 8** et **Redis** réels avec `Model::preventLazyLoading(true)` actif.

```mermaid
sequenceDiagram
    participant Test as Suite Pest Feature
    participant API as Laravel HTTP Kernel (/api/v1)
    participant MW as Middlewares (Sanctum, RBAC, Plan)
    participant DB as MySQL 8 (betlab_testing)
    participant Q as Redis Queue / Worker

    Test->>API: Requête HTTP JSON + Bearer Token
    API->>MW: Vérification Auth + Rôle + Plan + Quota
    MW->>DB: Lecture/Verrouillage Transactionnel
    DB-->>API: État persisté DECIMAL + UTC
    API->>Q: Dispatch Job (ex: RunBacktestJob)
    Q-->>DB: Exécution & Persistance résultats
    API-->>Test: Réponse JSON normée + Assertions DB/Ledger
```

### 1.1 Module Authentification & Sécurité (`tests/Feature/Auth/`)

| Suite / Test | Endpoint | Scénarios vérifiés |
| :--- | :--- | :--- |
| `RegisterAndLoginTest` | `POST /api/v1/auth/register`, `/login` | Création compte avec `role = user`, plan `free` par défaut, bankroll virtuelle d'onboarding optionnelle, émission token Sanctum avec capacités, rejet identifiants invalides (`401`), verrouillage anti-brute-force (`429`). |
| `TokenLifecycleTest` | `POST /api/v1/auth/logout`, `/me` | Révocation immédiate du token courant, isolation multi-appareils (Web + Mobile), rejet d'un token expiré ou révoqué (`401`). |
| `PasswordResetTest` | `POST /api/v1/auth/forgot-password`, `/reset-password` | Envoi mail via `Mail::fake()`, token à usage unique expirant après 60 min, révocation des sessions actives après changement. |
| `IdorProtectionTest` | Multi-endpoints | Utilisateur A tentant d'accéder aux bankrolls, tickets, stratégies ou backtests de l'utilisateur B -> `403` ou `404` systématique (zero data leak). |

### 1.2 Module RBAC, Abonnements & Quotas (`tests/Feature/Access/`)

| Suite / Test | Endpoint | Scénarios vérifiés |
| :--- | :--- | :--- |
| `PlanEntitlementMiddlewareTest` | Routes Pro / Premium | Matrice complète `free` vs `pro` vs `premium` sur backtests, walk-forward, nombre max de bankrolls actives, export CSV/PDF, historique accessible. Code erreur strict `PLAN_UPGRADE_REQUIRED` (`403`). |
| `QuotaEnforcementTest` | `POST /api/v1/bankrolls`, `/backtests` | Comptage atomique des quotas mensuels/globaux (ex. 1 bankroll max en Free -> 2e création refusée `403 QUOTA_EXCEEDED`). |
| `AdminRbacTest` | `/api/v1/admin/*` | Accès autorisé uniquement aux rôles `admin` / `super_admin` ; rejet des comptes `user` même `premium` ; audit log créé sur chaque action d'administration. |

### 1.3 Module Bankroll, Ledger & Tickets (`tests/Feature/Simulation/`)

| Suite / Test | Endpoint | Scénarios vérifiés |
| :--- | :--- | :--- |
| `BankrollLifecycleTest` | `GET/POST/PATCH /api/v1/bankrolls` | Création avec capital virtuel initial (`DECIMAL(15,2)`), écriture transaction initiale `initial_deposit` virtuelle, archivage, reset sécurisé (`TC-032`). |
| `TicketCreationTest` | `POST /api/v1/tickets` | Ticket simple, ticket combiné 2 à 10 jambes, calcul `total_odds` et `potential_payout`, débit atomique, création `bankroll_transaction`, rejet solde insuffisant, match commencé, match dupliqué. |
| `TicketImmutabilityTest` | `PATCH/DELETE /api/v1/tickets/{id}` | Rejet systématique sur ticket validé (`409` / `405`). |
| `TicketSettlementIntegrationTest` | Job `SettleMatchTicketsJob` + `GET /api/v1/tickets` | Règlement en lot de 100 tickets mixtes (simples + combinés + `void`) dès mise à jour du score d'un match ; vérification intégrité ledger global (`SUM(amount) + initial == current_balance`) et idempotence du job. |
| `BankrollConcurrencyTest` | `POST /api/v1/tickets` (multi-process) | Exécution parallèle sur MySQL 8 validant `SELECT ... FOR UPDATE` (`TC-028`, `TC-029`). |

### 1.4 Module Données Sportives & Snapshots de Cotes (`tests/Feature/SportsData/`)

| Suite / Test | Endpoint / Job | Scénarios vérifiés |
| :--- | :--- | :--- |
| `CatalogQueryTest` | `GET /api/v1/sports`, `/leagues`, `/matches` | Filtrage par sport, ligue, date UTC, statut ; présence du champ `data_origin` ; absence de requêtes N+1 (`preventLazyLoading`). |
| `OddsIngestionAppendOnlyTest` | Job `SyncOddsSnapshotsJob` | Insertion de nouveaux snapshots sans jamais écraser les anciens ; rejet de cotes `<= 1.0000` ; déduplication si cote strictement identique au dernier snapshot. |
| `ProviderFallbackTest` | `SportsDataProviderManager` | Simulation timeout / HTTP 503 du provider externe -> marquage `data_origin = unavailable`, circuit-breaker Redis, zéro crash applicatif. |

### 1.5 Module Stratégies & Backtesting Asynchrone (`tests/Feature/Backtesting/`)

| Suite / Test | Endpoint / Job | Scénarios vérifiés |
| :--- | :--- | :--- |
| `StrategyCrudAndValidationTest` | `/api/v1/strategies` | Validation stricte du DSL JSON des règles (opérateurs, marchés, mise fixe / % bankroll / Kelly fractionnaire), versioning immuable lors du lancement d'un backtest. |
| `BacktestAsyncLifecycleTest` | `POST /api/v1/backtests` + `GET /api/v1/backtests/{id}` | Retour immédiat `202 Accepted` (`status = queued`), exécution job (`running -> completed`), persistance des `backtest_bets`, `equity_curve` et métriques (`roi`, `yield`, `max_drawdown_abs`, `max_drawdown_pct`, `sharpe_ratio`, `win_rate`). |
| `BacktestAntiBiasIntegrationTest` | `RunBacktestJob` | Validation complète de `TC-021`, `TC-022` et `TC-023` (anti-look-ahead, anti-post-kickoff, Walk-Forward étanche). |
| `BacktestFailureHandlingTest` | `RunBacktestJob` | Gestion propre d'une période sans matchs (`status = completed`, `total_bets = 0`, métriques à `0.00`) et d'une erreur interne (`status = failed`, message utilisateur sûr sans stack trace, restitution du quota). |

### 1.6 Module Synchronisation Mobile Offline (`tests/Feature/Sync/`)

| Suite / Test | Endpoint | Scénarios vérifiés |
| :--- | :--- | :--- |
| `SyncBatchIdempotencyTest` | `POST /api/v1/sync/batch` | Rejeu identique et rejeu cross-batch du même `client_uuid` (`TC-019`). |
| `SyncPartialRejectionTest` | `POST /api/v1/sync/batch` | Batch mixte contenant opérations valides + match commencé + solde insuffisant (`TC-020`), traitement séquentiel ordonné par `client_created_at`. |
| `SyncDeltaPullTest` | `GET /api/v1/sync/delta?since={iso_utc}` | Récupération incrémentale des tickets réglés, mises à jour de bankroll et matchs modifiés depuis le dernier curseur UTC sans re-télécharger tout l'historique. |

### 1.7 Module Facturation SaaS & Webhooks (`tests/Feature/Billing/`)

> Rappel : les paiements concernent **exclusivement l'abonnement logiciel SaaS** (Free/Pro/Premium), jamais de mise ni de fonds de jeu.

| Suite / Test | Endpoint | Scénarios vérifiés |
| :--- | :--- | :--- |
| `WebhookSignatureVerificationTest` | `POST /api/v1/webhooks/billing/{provider}` | Rejet immédiat (`400`/`401`) si signature HMAC invalide ou timestamp expiré (anti-replay). |
| `SubscriptionActivationWebhookTest` | Webhook `invoice.paid` / `subscription.updated` | Passage atomique `free -> pro`, enregistrement facture SaaS, idempotence si le webhook est livré 3 fois par Stripe/Flutterwave/Paystack (`event_id` unique). |
| `SubscriptionCancellationTest` | Webhook `subscription.deleted` / `invoice.payment_failed` | Passage en période de grâce puis downgrade propre vers `free` sans suppression des données utilisateur. |

---

## 2. Plan de Tests d'Intégration Frontend Web (`web/`)

### 2.1 Tests d'Intégration Composants (`Vitest + RTL + MSW`)
- **Authentification & Guards de routes** : redirection automatique vers `/login` sur `401`, affichage du paywall de mise à niveau sur `403 PLAN_UPGRADE_REQUIRED` (jamais d'écran blanc).
- **Constructeur de Ticket (Bet Slip)** :
  - Ajout/suppression de sélections, calcul en direct de la cote combinée et du gain potentiel (cohérent à 2 décimales avec le backend).
  - Blocage UI si mise > solde disponible (doublant la validation serveur).
  - Affichage explicite de l'erreur serveur `MATCH_ALREADY_STARTED` ou `INSUFFICIENT_VIRTUAL_BALANCE`.
- **Dashboard & Graphiques (`Recharts`)** : rendu des courbes d'équité et de drawdown avec données vides, négatives et positives, affichage du badge `Données synthétiques (Dev)` lorsque `data_origin === 'synthetic_dev'`.
- **Constructeur de Stratégie & Polling Backtest** : soumission du formulaire Zod -> transition d'état TanStack Query (`queued -> running -> completed`) -> affichage des métriques et tableau des paris simulés.

### 2.2 Parcours E2E Critiques (`Playwright`)
1. `e2e/auth-and-onboarding.spec.ts` : Inscription -> création de bankroll virtuelle `1000.00` -> vérifications dashboard.
2. `e2e/ticket-simulation-flow.spec.ts` : Sélection de 2 matchs pré-match -> validation ticket combiné -> vérification débit solde -> simulation règlement via commande artisan de test -> vérification crédit & journal ledger.
3. `e2e/free-paywall.spec.ts` : Connexion compte Free -> tentative d'accès Walk-Forward / Export -> affichage modal upgrade + confirmation rejet serveur `403`.
4. `e2e/backtest-execution.spec.ts` : Création stratégie -> lancement backtest -> attente fin job -> vérification affichage ROI, Yield, Max Drawdown et courbe d'équité.
5. `e2e/i18n-and-disclaimer.spec.ts` : Changement de langue (`FR <-> EN`), présence visible de la mention « Simulation virtuelle — Aucun argent réel ».

---

## 3. Plan de Tests d'Intégration Mobile (`mobile/`)

### 3.1 Tests d'Intégration Locaux (`flutter_test` + Drift `NativeDatabase.memory()`)
- **Migrations SQLite Drift** : test d'ouverture du schéma v1 et intégrité des clés étrangères et index sur `local_tickets`, `local_bankrolls`, `sync_queue`.
- **Workflow Offline-First complet** :
  1. État réseau simulé `offline`.
  2. Création d'un ticket virtuel : insertion dans `local_tickets` (`sync_status = pending`), débit provisoire local, empilement dans `sync_queue` avec `client_uuid` v4.
  3. Reconnexion réseau simulée (`ConnectivityService -> online`).
  4. `SyncEngine` envoie le batch via `Dio` mocké -> réception `applied` -> mise à jour `server_id`, `sync_status = synced`, purge de l'item dans `sync_queue`.
- **Test de résilience réseau (Crash / Timeout mid-sync)** :
  - Premier appel `POST /api/v1/sync/batch` lève `DioExceptionType.receiveTimeout` après exécution côté serveur simulé.
  - `SyncEngine` ré-envoie le **même `client_uuid`** avec backoff exponentiel -> reçoit `duplicate_ignored` + `server_id` -> réconcilie proprement la base locale sans doublon ni écart de solde.
- **Test de conflit serveur** : serveur renvoie `rejected (MATCH_ALREADY_STARTED)` -> le client recrédite le solde provisoire local, marque le ticket en erreur définitive et affiche une notification claire à l'utilisateur.

### 3.2 Tests d'Intégration Appareil (`integration_test/`)
- Connexion sécurisée + persistance token dans `flutter_secure_storage` + restauration au redémarrage.
- Bascule mode avion -> création ticket -> reconnexion -> synchronisation automatique via `Workmanager` / déclencheur foreground -> vérification solde réconcilié.

---

## 4. Commandes d'Exécution de Référence

```powershell
# Backend : suite complète (Unit + Integration sur MySQL 8)
cd c:\laragon\www\betbacktest\backend
php artisan test --env=testing
php artisan test --group=concurrency --env=testing

# Web : tests d'intégration Vitest + RTL + MSW, puis E2E Playwright
cd c:\laragon\www\betbacktest\web
npm run test:ci
npx playwright test

# Mobile : tests unitaires, widgets et intégration Drift/Sync
cd c:\laragon\www\betbacktest\mobile
flutter test --coverage
```
