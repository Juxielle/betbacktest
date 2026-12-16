# Catalogue Visuel des Diagrammes d'Architecture & Conception — BETLAB

> **Référence** : Consolidation des **5 diagrammes normatifs obligatoires** (Section 26 de la spécification BETLAB) en syntaxe Mermaid standardisée.  
> **Positionnement** : Plateforme SaaS de backtesting quantitatif et de simulation virtuelle de paris sportifs (**zéro argent réel**, précision `DECIMAL`, horodatage `UTC`).

---

## Table des Matières

1. [Diagramme d'Architecture Globale](#1-diagramme-darchitecture-globale)
2. [Diagramme de Cas d'Utilisation](#2-diagramme-de-cas-dutilisation)
3. [Diagramme de Classes Métier Clés](#3-diagramme-de-classes-métier-clés)
4. [Diagrammes des Principales Séquences Métier](#4-diagrammes-des-principales-séquences-métier)
   - [4.1 Validation de Ticket (Verrouillage Bankroll) & Règlement Automatique](#41-validation-de-ticket-verrouillage-bankroll--règlement-automatique)
   - [4.2 Backtesting Quantitatif Asynchrone & Garde-Fou Anti-Biais](#42-backtesting-quantitatif-asynchrone--garde-fou-anti-biais)
   - [4.3 Synchronisation Mobile Offline-First & Idempotence](#43-synchronisation-mobile-offline-first--idempotence)
5. [Diagramme Entité-Association Global (MCD / MLD)](#5-diagramme-entité-association-global-mcd--mld)

---

## 1. Diagramme d'Architecture Globale

```mermaid
flowchart TB
    subgraph CLIENTS["Couche Présentation & Clients"]
        WEB["Web SPA (React, TypeScript Strict, Vite, TanStack Query, Zustand, Recharts)"]
        MOB["App Mobile (Flutter 3.32+, Riverpod, Dio, Drift SQLite Offline-First, Workmanager)"]
    end

    subgraph EDGE["Passerelle & Sécurité Edge"]
        GW["Nginx / CDN / TLS 1.3 / Rate Limiting"]
    end

    subgraph BACKEND["Backend API & Moteurs Métier (Laravel 12 / PHP 8.3)"]
        API["API REST /api/v1/* (Sanctum, RBAC, Plan Entitlements, Quotas)"]
        SIM["Module Simulation & Ledger Virtuel (bcmath DECIMAL, Lock FOR UPDATE)"]
        BT["Moteur Backtesting Quantitatif (Anti-Look-Ahead, Walk-Forward, KPIs)"]
        SYNC["Moteur Sync Mobile (Idempotence client_uuid, Delta Pull)"]
        BILL["Module Abonnements SaaS (Plans Free/Pro/Premium, Webhooks)"]
        INGEST["Adaptateur Données Sportives (verified_historical / live_provider / synthetic_dev)"]
    end

    subgraph ASYNC["Exécution Asynchrone & Planification"]
        Q_CRIT["Workers Redis Queue critical & settlement"]
        Q_BT["Workers Redis Queue backtests (Isolés)"]
        SCHED["Laravel Scheduler (Ingestion, Règlements, Audit Ledger)"]
    end

    subgraph DATA["Couche Persistance & Stockage"]
        MYSQL["MySQL 8.0 InnoDB (Primary + Read Replica, DECIMAL, UTC, PITR)"]
        REDIS["Redis 7 (Cache, Queues, Locks, Rate Limit)"]
        S3["Stockage Objet S3 (Exports CSV/PDF, Backups Chiffrés)"]
    end

    subgraph EXT["Services Externes"]
        PROV["Fournisseurs Données Sportives (Sous Licence)"]
        PAY["Passerelles Paiement SaaS (Stripe / Paystack / Flutterwave — Abonnements Uniquement)"]
        OBS["Observabilité (Sentry, Horizon, Logs JSON, Métriques)"]
    end

    WEB --> GW
    MOB --> GW
    GW --> API

    API --> SIM
    API --> BT
    API --> SYNC
    API --> BILL

    SIM --> MYSQL
    SYNC --> SIM
    SYNC --> MYSQL
    BT --> REDIS
    BILL --> MYSQL
    BILL --> PAY

    REDIS --> Q_CRIT
    REDIS --> Q_BT
    SCHED --> REDIS
    SCHED --> INGEST
    INGEST --> PROV
    INGEST --> MYSQL

    Q_CRIT --> SIM
    Q_CRIT --> MYSQL
    Q_BT --> BT
    Q_BT --> MYSQL
    Q_BT --> S3

    API -.-> OBS
    Q_CRIT -.-> OBS
    Q_BT -.-> OBS
```

---

## 2. Diagramme de Cas d'Utilisation

```mermaid
flowchart LR
    GUEST(["Visiteur"])
    FREE(["Utilisateur Free"])
    PRO(["Utilisateur Pro / Premium"])
    ADMIN(["Administrateur Plateforme"])
    SYS(["Système / Scheduler"])

    subgraph AUTH_UC["Authentification & Compte"]
        UC1["S'inscrire / Se connecter (Sanctum)"]
        UC2["Gérer profil, langue FR/EN & sécurité"]
        UC3["Souscrire / Gérer abonnement SaaS"]
    end

    subgraph SIM_UC["Simulation Virtuelle (Zéro Argent Réel)"]
        UC4["Créer / Réinitialiser bankroll virtuelle"]
        UC5["Consulter catalogue matchs & snapshots de cotes"]
        UC6["Composer & valider ticket simple ou combiné"]
        UC7["Consulter journal comptable (Ledger) & KPIs"]
        UC8["Simuler hors-ligne & synchroniser (Mobile)"]
    end

    subgraph BT_UC["Stratégies & Backtesting Quantitatif"]
        UC9["Créer & versionner une stratégie de règles"]
        UC10["Exécuter un backtest historique anti-biais"]
        UC11["Lancer validation Walk-Forward (Premium)"]
        UC12["Analyser ROI, Yield, Max Drawdown & exporter CSV/PDF"]
    end

    subgraph OPS_UC["Administration & Exploitation"]
        UC13["Superviser utilisateurs, rôles RBAC & quotas"]
        UC14["Auditer data_origin, intégrité ledger & jobs"]
        UC15["Ingérer matchs, scores & cotes pré-match"]
        UC16["Régler automatiquement les tickets terminés"]
    end

    GUEST --> UC1

    FREE --> UC2
    FREE --> UC3
    FREE --> UC4
    FREE --> UC5
    FREE --> UC6
    FREE --> UC7
    FREE --> UC8
    FREE --> UC9
    FREE --> UC10

    PRO --> UC4
    PRO --> UC6
    PRO --> UC8
    PRO --> UC9
    PRO --> UC10
    PRO --> UC11
    PRO --> UC12
    PRO --> UC3

    ADMIN --> UC13
    ADMIN --> UC14

    SYS --> UC15
    SYS --> UC16
```

---

## 3. Diagramme de Classes Métier Clés

```mermaid
classDiagram
    class User {
        +bigint id
        +string email
        +string role
        +string locale
        +timestamp email_verified_at
        +hasRole(string role) bool
        +activeSubscription() Subscription
    }

    class Subscription {
        +bigint id
        +bigint user_id
        +string plan_code
        +string status
        +timestamp starts_at
        +timestamp ends_at
        +canAccessFeature(string feature) bool
    }

    class Bankroll {
        +bigint id
        +bigint user_id
        +string name
        +string currency_display
        +decimal initial_balance
        +decimal current_balance
        +string status
        +debit(decimal stake, string ref) BankrollTransaction
        +credit(decimal payout, string ref) BankrollTransaction
        +resetToInitial() BankrollTransaction
    }

    class BankrollTransaction {
        +bigint id
        +bigint bankroll_id
        +string type
        +decimal amount
        +decimal balance_before
        +decimal balance_after
        +string reference_type
        +bigint reference_id
        +timestamp created_at
    }

    class SportMatch {
        +bigint id
        +bigint league_id
        +string status
        +timestamp kickoff_at
        +int home_score
        +int away_score
        +string data_origin
        +isBettablePreMatch(timestamp nowUtc) bool
    }

    class OddsSnapshot {
        +bigint id
        +bigint match_id
        +string market_type
        +string selection_key
        +decimal odds
        +timestamp captured_at
        +string data_origin
        +isValidPreMatchFor(SportMatch match) bool
    }

    class Ticket {
        +bigint id
        +uuid client_uuid
        +bigint bankroll_id
        +string type
        +string status
        +decimal stake
        +decimal original_odds
        +decimal effective_odds
        +decimal potential_payout
        +decimal payout
        +decimal net_profit
        +timestamp locked_at
        +timestamp settled_at
        +isImmutable() bool
        +settle(array selectionResults) void
    }

    class TicketSelection {
        +bigint id
        +bigint ticket_id
        +bigint match_id
        +bigint odds_snapshot_id
        +decimal locked_odds
        +decimal effective_odds
        +string result_status
    }

    class Strategy {
        +bigint id
        +bigint user_id
        +string name
        +int version
        +json rules_dsl
        +string staking_mode
        +decimal staking_param
        +freezeSnapshot() array
    }

    class BacktestRun {
        +bigint id
        +bigint user_id
        +bigint strategy_id
        +string status
        +string mode
        +timestamp period_start
        +timestamp period_end
        +decimal initial_capital
        +decimal final_capital
        +decimal net_profit
        +decimal effective_staked
        +decimal roi_pct
        +decimal yield_pct
        +decimal max_drawdown_abs
        +decimal max_drawdown_pct
        +string data_origin
        +computeMetrics(array bets) void
    }

    class BacktestBet {
        +bigint id
        +bigint backtest_run_id
        +bigint match_id
        +bigint odds_snapshot_id
        +decimal stake
        +decimal odds
        +decimal payout
        +decimal equity_after
        +string status
        +timestamp evaluated_at
    }

    User "1" --> "0..*" Subscription : possède
    User "1" --> "1..*" Bankroll : gère
    User "1" --> "0..*" Strategy : conçoit
    Bankroll "1" --> "0..*" BankrollTransaction : journalise
    Bankroll "1" --> "0..*" Ticket : finance
    Ticket "1" *-- "1..*" TicketSelection : compose
    TicketSelection "*" --> "1" SportMatch : cible
    TicketSelection "*" --> "1" OddsSnapshot : verrouille
    SportMatch "1" --> "0..*" OddsSnapshot : historise
    Strategy "1" --> "0..*" BacktestRun : exécute
    BacktestRun "1" *-- "0..*" BacktestBet : simule
    BacktestBet "*" --> "1" SportMatch : évalue
    BacktestBet "*" --> "1" OddsSnapshot : utilise
```

---

## 4. Diagrammes des Principales Séquences Métier

### 4.1 Validation de Ticket (Verrouillage Bankroll) & Règlement Automatique

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client Web / Mobile
    participant API as TicketController (/api/v1/tickets)
    participant SimSvc as TicketValidationService
    participant DB as MySQL 8 (InnoDB)
    participant Worker as SettleMatchTicketsJob

    Client->>API: POST /api/v1/tickets (bankroll_id, stake, selections)
    API->>SimSvc: validateAndCreate(user, dto)
    SimSvc->>DB: BEGIN TRANSACTION
    SimSvc->>DB: SELECT * FROM bankrolls WHERE id = ? FOR UPDATE
    DB-->>SimSvc: Bankroll verrouillée (current_balance)

    alt Solde insuffisant ou Match déjà commencé (now >= kickoff_at)
        SimSvc->>DB: ROLLBACK
        SimSvc-->>API: Exception métier (422)
        API-->>Client: 422 INSUFFICIENT_VIRTUAL_BALANCE / MATCH_ALREADY_STARTED
    else Validation conforme
        SimSvc->>DB: Lecture immuable des OddsSnapshots pré-match
        SimSvc->>SimSvc: Calcul bcmath total_odds DECIMAL(10,4) & payout DECIMAL(15,2)
        SimSvc->>DB: INSERT tickets (status=validated) + ticket_selections (locked_odds)
        SimSvc->>DB: UPDATE bankrolls SET current_balance = current_balance - stake
        SimSvc->>DB: INSERT bankroll_transactions (type=ticket_stake, amount=-stake)
        SimSvc->>DB: COMMIT
        SimSvc-->>API: TicketDto (201 Created)
        API-->>Client: 201 Created (ticket figé + nouveau solde)
    end

    Note over DB,Worker: Plus tard — Fin officielle du match (status = finished / cancelled)
    Worker->>DB: BEGIN TRANSACTION
    Worker->>DB: SELECT tickets validated impactés + SELECT bankroll FOR UPDATE
    Worker->>Worker: Recalcul combinaisons (gestion won / lost / void -> effective_odds = 1.0000)
    Worker->>DB: UPDATE ticket_selections & tickets (status, payout, net_profit, settled_at)
    Worker->>DB: UPDATE bankrolls (+payout si won/void) + INSERT bankroll_transactions
    Worker->>DB: COMMIT (Idempotent — ne retraite jamais un ticket déjà settled)
```

### 4.2 Backtesting Quantitatif Asynchrone & Garde-Fou Anti-Biais

```mermaid
sequenceDiagram
    autonumber
    participant User as Utilisateur (Web / Mobile)
    participant API as BacktestController (/api/v1/backtests)
    participant Gate as Plan & Quota Middleware
    participant Queue as Redis Queue (backtests)
    participant Engine as RunBacktestJob / BacktestEngine
    participant DB as MySQL 8 (Read Replica / Primary)

    User->>API: POST /api/v1/backtests (strategy_id, period_start, period_end, mode)
    API->>Gate: Vérification Plan (Free/Pro/Premium) + Quota mensuel
    alt Plan insuffisant ou Quota atteint
        Gate-->>User: 403 PLAN_UPGRADE_REQUIRED / QUOTA_EXCEEDED
    else Autorisé
        API->>DB: INSERT backtest_runs (status=queued, strategy_snapshot_json)
        API->>Queue: Dispatch RunBacktestJob(backtest_run_id)
        API-->>User: 202 Accepted (backtest_run_id, status=queued)
    end

    Queue->>Engine: Consomme RunBacktestJob
    Engine->>DB: UPDATE backtest_runs SET status=running
    Engine->>DB: Curseur chronologique matchs (kickoff_at BETWEEN start AND end ORDER BY kickoff_at ASC)

    loop Pour chaque match m dans la fenêtre (strictement chronologique)
        Engine->>DB: Contexte historique STRICTEMENT kickoff_at < m.kickoff_at
        Engine->>DB: Dernier OddsSnapshot avec captured_at < m.kickoff_at (Zéro cote post-kickoff)
        alt Aucun snapshot pré-match valide
            Engine->>Engine: Ignore match (skipped_missing_odds_count++)
        else Règle stratégie satisfaite
            Engine->>Engine: Calcule mise (Flat / % / Kelly) + simule issue sur score officiel
            Engine->>Engine: Met à jour equity_t, peak_t, dd_abs_t, dd_pct_t (bcmath DECIMAL)
        end
    end

    Engine->>Engine: Calcule ROI, Yield (hors void), Max Drawdown Abs & %, Win Rate
    Engine->>DB: INSERT backtest_bets + UPDATE backtest_runs (status=completed, métriques, data_origin)
    User->>API: GET /api/v1/backtests/{id}
    API-->>User: 200 OK (Métriques exactes + Courbe d'équité + Warning si synthetic_dev)
```

### 4.3 Synchronisation Mobile Offline-First & Idempotence

```mermaid
sequenceDiagram
    autonumber
    participant UI as Mobile UI (Flutter)
    participant Drift as Drift SQLite Local
    participant Sync as SyncEngine (Workmanager / Foreground)
    participant API as SyncController (/api/v1/sync/batch)
    participant DB as MySQL 8

    Note over UI,Drift: Mode Hors-Ligne (Avion / Perte réseau)
    UI->>Drift: Crée ticket local (client_uuid=UUIDv4, sync_status=pending)
    Drift->>Drift: Débit provisoire local + Enqueue dans sync_queue

    Note over Sync,API: Reconnexion Réseau Détectée
    Sync->>Drift: Lit opérations pending ordonnées par client_created_at
    Sync->>API: POST /api/v1/sync/batch (Idempotency-Key + [opérations avec client_uuid])

    loop Pour chaque opération du lot
        API->>DB: Recherche UNIQUE(user_id, client_uuid) dans sync_operations / tickets
        alt client_uuid déjà traité (Rejeu réseau / Timeout précédent)
            API-->>API: Réponse idempotente (status=duplicate_ignored, server_id existant — Zéro double débit)
        else Nouvelle opération
            API->>DB: Transaction atomique (Lock bankroll + vérif kickoff_at + validation)
            alt Succès
                API-->>API: status=applied, server_id, nouveau solde
            else Rejet métier (ex: match commencé entre-temps)
                API-->>API: status=rejected, error_code=MATCH_ALREADY_STARTED
            end
        end
    end

    API-->>Sync: 200 OK (Rapport par client_uuid + server_cursor_utc)
    Sync->>Drift: Réconcilie statuts locaux (synced / rejected) + purge sync_queue
    Sync->>API: GET /api/v1/sync/delta?since={last_cursor_utc}
    API-->>Sync: Delta tickets réglés & soldes officiels serveur
    Sync->>Drift: Met à jour cache local SQLite (Source de vérité serveur)
    Drift-->>UI: Rafraîchissement réactif Riverpod
```

---

## 5. Diagramme Entité-Association Global (MCD / MLD)

> *Convention de précision SQL* : tous les champs monétaires virtuels sont stockés en `DECIMAL(15,2)`, les cotes et taux en `DECIMAL(10,4)`, les horodatages en `TIMESTAMP` / `DATETIME` **UTC**, et `data_origin` suit l'énumération canonique `('verified_historical', 'live_provider', 'synthetic_dev', 'unavailable')`.

```mermaid
erDiagram
    USERS {
        bigint id PK
        varchar email UK
        varchar password_hash
        enum role "user|analyst|admin|super_admin"
        varchar locale "fr|en"
        timestamp created_at "UTC"
    }

    PLANS {
        bigint id PK
        varchar code UK "free|pro|premium"
        decimal price_monthly "DECIMAL(15,2)"
        json quotas_json
        json features_json
    }

    SUBSCRIPTIONS {
        bigint id PK
        bigint user_id FK
        bigint plan_id FK
        enum status "active|past_due|cancelled|expired"
        varchar provider "stripe|paystack|flutterwave"
        varchar provider_sub_id UK
        timestamp starts_at "UTC"
        timestamp ends_at "UTC"
    }

    BANKROLLS {
        bigint id PK
        bigint user_id FK
        varchar name
        decimal initial_balance "DECIMAL(15,2)"
        decimal current_balance "DECIMAL(15,2)"
        enum status "active|archived"
        timestamp created_at "UTC"
    }

    BANKROLL_TRANSACTIONS {
        bigint id PK
        bigint bankroll_id FK
        enum type "initial_deposit|ticket_stake|ticket_win|ticket_refund|bankroll_reset"
        decimal amount "DECIMAL(15,2)"
        decimal balance_before "DECIMAL(15,2)"
        decimal balance_after "DECIMAL(15,2)"
        varchar reference_type
        bigint reference_id
        timestamp created_at "UTC"
    }

    SPORTS {
        bigint id PK
        varchar code UK
        varchar name
        boolean is_active
    }

    LEAGUES {
        bigint id PK
        bigint sport_id FK
        varchar external_id
        varchar name
        varchar country_code
    }

    MATCHES {
        bigint id PK
        bigint league_id FK
        varchar external_id
        varchar home_team
        varchar away_team
        enum status "scheduled|live|finished|postponed|cancelled"
        timestamp kickoff_at "UTC"
        int home_score
        int away_score
        enum data_origin "verified_historical|live_provider|synthetic_dev|unavailable"
    }

    ODDS_SNAPSHOTS {
        bigint id PK
        bigint match_id FK
        varchar market_type
        varchar selection_key
        decimal odds "DECIMAL(10,4)"
        timestamp captured_at "UTC"
        enum data_origin "verified_historical|live_provider|synthetic_dev|unavailable"
    }

    TICKETS {
        bigint id PK
        uuid client_uuid UK "Idempotence mobile"
        bigint bankroll_id FK
        enum type "single|accumulator"
        enum status "validated|won|lost|void"
        decimal stake "DECIMAL(15,2)"
        decimal original_odds "DECIMAL(10,4)"
        decimal effective_odds "DECIMAL(10,4)"
        decimal potential_payout "DECIMAL(15,2)"
        decimal payout "DECIMAL(15,2)"
        decimal net_profit "DECIMAL(15,2)"
        timestamp locked_at "UTC"
        timestamp settled_at "UTC"
    }

    TICKET_SELECTIONS {
        bigint id PK
        bigint ticket_id FK
        bigint match_id FK
        bigint odds_snapshot_id FK
        decimal locked_odds "DECIMAL(10,4)"
        decimal effective_odds "DECIMAL(10,4)"
        enum result_status "pending|won|lost|void"
    }

    STRATEGIES {
        bigint id PK
        bigint user_id FK
        varchar name
        int version
        json rules_dsl
        varchar staking_mode
        decimal staking_param "DECIMAL(10,4)"
        timestamp updated_at "UTC"
    }

    BACKTEST_RUNS {
        bigint id PK
        bigint user_id FK
        bigint strategy_id FK
        enum status "queued|running|completed|failed"
        enum mode "standard|walk_forward"
        timestamp period_start "UTC"
        timestamp period_end "UTC"
        decimal initial_capital "DECIMAL(15,2)"
        decimal final_capital "DECIMAL(15,2)"
        decimal net_profit "DECIMAL(15,2)"
        decimal effective_staked "DECIMAL(15,2)"
        decimal roi_pct "DECIMAL(10,4)"
        decimal yield_pct "DECIMAL(10,4)"
        decimal max_drawdown_abs "DECIMAL(15,2)"
        decimal max_drawdown_pct "DECIMAL(10,4)"
        enum data_origin "verified_historical|live_provider|synthetic_dev|unavailable"
    }

    BACKTEST_BETS {
        bigint id PK
        bigint backtest_run_id FK
        bigint match_id FK
        bigint odds_snapshot_id FK
        decimal stake "DECIMAL(15,2)"
        decimal odds "DECIMAL(10,4)"
        decimal payout "DECIMAL(15,2)"
        decimal equity_after "DECIMAL(15,2)"
        enum status "won|lost|void"
        timestamp evaluated_at "UTC"
    }

    SYNC_OPERATIONS {
        bigint id PK
        bigint user_id FK
        uuid client_uuid UK
        varchar idempotency_key
        varchar operation_type
        enum status "applied|duplicate_ignored|rejected"
        json response_payload
        timestamp processed_at "UTC"
    }

    AUDIT_LOGS {
        bigint id PK
        bigint actor_user_id FK
        varchar action
        varchar entity_type
        bigint entity_id
        json metadata_json
        timestamp created_at "UTC"
    }

    USERS ||--o{ SUBSCRIPTIONS : "souscrit"
    PLANS ||--o{ SUBSCRIPTIONS : "definit"
    USERS ||--o{ BANKROLLS : "detient"
    BANKROLLS ||--o{ BANKROLL_TRANSACTIONS : "trace"
    BANKROLLS ||--o{ TICKETS : "engage"
    TICKETS ||--|{ TICKET_SELECTIONS : "contient"
    SPORTS ||--o{ LEAGUES : "regroupe"
    LEAGUES ||--o{ MATCHES : "planifie"
    MATCHES ||--o{ ODDS_SNAPSHOTS : "enregistre"
    MATCHES ||--o{ TICKET_SELECTIONS : "reference"
    ODDS_SNAPSHOTS ||--o{ TICKET_SELECTIONS : "verrouille"
    USERS ||--o{ STRATEGIES : "cree"
    STRATEGIES ||--o{ BACKTEST_RUNS : "lance"
    USERS ||--o{ BACKTEST_RUNS : "possede"
    BACKTEST_RUNS ||--o{ BACKTEST_BETS : "genere"
    MATCHES ||--o{ BACKTEST_BETS : "simule"
    ODDS_SNAPSHOTS ||--o{ BACKTEST_BETS : "cote"
    USERS ||--o{ SYNC_OPERATIONS : "synchronise"
    USERS ||--o{ AUDIT_LOGS : "audite"
```
