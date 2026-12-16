# Architecture Mobile — Flutter 3.32+ Offline-First

> **Stack** : Flutter 3.32+ / Dart 3 · Clean Architecture Modulaire · Riverpod · Dio · Drift (SQLite) · `flutter_secure_storage` · Workmanager · `connectivity_plus` · `intl`  
> **Répertoire racine** : `mobile/`

---

## 1. Objectifs Architecturaux de l'Application Mobile

L'application mobile BETLAB (iOS & Android) offre une expérience fluide, réactive et **utilisable sans connexion réseau** (consultation des matchs en cache, suivi des portefeuilles virtuels, consultation des stratégies et résultats de backtest, préparation de brouillons et placement de tickets pré-match en file hors ligne avec garde-fous serveur stricts).

### Principes Clés
1. **Clean Architecture Modulaire par Feature** : Séparation stricte `domain` / `data` / `presentation` pour garantir testabilité et indépendance vis-à-vis des plugins natifs.
2. **Offline-First par défaut** : L'UI lit systématiquement les flux réactifs de la base **Drift (SQLite)** comme cache local de référence (*Single Source of Truth locale*), pendant que le moteur de synchronisation met à jour Drift en arrière-plan depuis l'API Laravel.
3. **Zéro logique métier autoritaire dupliquée** : Le client Flutter ne règle jamais un ticket, n'autorise jamais un pari après le coup d'envoi de façon définitive et ne calcule pas le backtest complet. Les états locaux non synchronisés sont explicitement distingués par un statut `PENDING_SYNC`.
4. **Identité visuelle Dark Premium cohérente** : Mêmes tokens de couleurs sémantiques, chiffres tabulaires (`FontFeature.tabularFigures()`) et badge de données virtuelles/synthétiques que le client Web.

---

## 2. Structure des Répertoires (`mobile/lib/`)

```text
mobile/
├── lib/
│   ├── main.dart
│   ├── app/
│   │   ├── app.dart                 # MaterialApp.router, ThemeData dark/light, Localizations
│   │   └── router/                  # GoRouter (ShellRoute bottom nav + routes secondaires + guards auth)
│   ├── core/
│   │   ├── config/                  # EnvConfig (API URL, BETLAB_APP_NAME, timeouts)
│   │   ├── database/                # Drift AppDatabase, Tables, DAOs, Migrations SQLite locales
│   │   ├── network/                 # DioClient + Interceptors (Auth, Retry, Connectivity, Logging, Idempotency)
│   │   ├── security/                # SecureTokenStorage (flutter_secure_storage), DeviceIdProvider
│   │   ├── sync/                    # SyncEngine, SyncQueueManager, WorkmanagerDispatcher, ConflictResolver
│   │   ├── theme/                   # BetlabColors, BetlabTypography, BetlabTheme
│   │   ├── utils/                   # DecimalFormatter, UtcDateHelper, UuidV4Generator
│   │   └── widgets/                 # SyncStatusBanner, OfflineBadge, KpiCard, VirtualModeNotice
│   └── features/
│       ├── auth/                    # Login, Register, Device registration, Logout
│       ├── dashboard/               # Vue synthetique portefeuilles, dernieres performances, etat sync
│       ├── sports/                  # Matchs du jour/a venir, stats d'equipes, cotes en cache
│       ├── bankroll/                # Portefeuilles virtuels, transactions, courbe d'equite
│       ├── simulation/              # Creation ticket virtuel (online/offline), suivi tickets, settlements
│       ├── strategies/              # Liste, detail, creation/edition de brouillons, lancement de runs
│       ├── backtesting/             # Consultation hors ligne des rapports termines, suivi de nouveaux runs
│       ├── gamification/            # Challenges, badges, progression pedagogique
│       └── profile/                 # Profil, preferences, abonnement, gestion appareils, diagnostics sync
└── test/
    ├── unit/                        # Tests domain, SyncEngine, ConflictResolver, DAOs Drift en memoire
    ├── widget/                      # Tests ecrans & composants Riverpod
    └── integration/                 # Parcours complets offline -> online
```

### Structure Interne d'une Feature (`lib/features/simulation/`)

```text
lib/features/simulation/
├── domain/
│   ├── entities/                    # Entites Dart pures immuables (BettingTicket, TicketSelection)
│   ├── repositories/                # Interfaces abstraites (SimulationRepository)
│   └── usecases/                    # Cas d'usage (PlaceVirtualTicketUseCase, WatchPortfolioTicketsUseCase)
├── data/
│   ├── datasources/
│   │   ├── simulation_local_ds.dart # Requetes Drift + ecriture dans local_sync_queue
│   │   └── simulation_remote_ds.dart# Appels Dio /api/v1/tickets
│   ├── models/                      # DTO JSON (fromJson/toJson) + mappers vers Drift & Domain
│   └── repositories/                # SimulationRepositoryImpl (orchestration Local + Remote + SyncQueue)
└── presentation/
    ├── providers/                   # Riverpod AsyncNotifier / StreamProvider
    ├── screens/                     # TicketsScreen, BetSlipScreen, TicketDetailScreen
    └── widgets/                     # TicketCard, SyncStateChip, OddsSelectionTile
```

---

## 3. Flux de Données et Couches Applicatives

```mermaid
flowchart TB
    UI["Presentation Layer\n(Flutter Widgets + GoRouter)"]
    Riverpod["State Layer\n(Riverpod Providers / Notifiers)"]
    Domain["Domain Layer\n(Entities + UseCases + Repo Contracts)"]
    RepoImpl["Data Layer\n(Repository Implementations)"]
    Drift["Local DataSource\n(Drift / SQLite + local_sync_queue)"]
    Dio["Remote DataSource\n(Dio + Interceptors)"]
    SyncWorker["SyncEngine & Workmanager\n(Foreground + Background Sync)"]
    Laravel["Laravel Backend API\n(/api/v1/*)"]

    UI --> Riverpod
    Riverpod --> Domain
    Domain --> RepoImpl
    RepoImpl -->|"Streams reactifs (Lecture)"| Drift
    RepoImpl -->|"Mutations offline-safe"| Drift
    RepoImpl -->|"Appels directs si online"| Dio
    SyncWorker -->|"Push local_sync_queue & Pull delta"| Drift
    SyncWorker --> Dio
    Dio -->|"HTTPS + Bearer Token"| Laravel
```

---

## 4. Gestion d'État (Riverpod)

- **`StreamProvider`** : Utilisé pour toutes les données stockées dans Drift (`watchPortfoliosProvider`, `watchTicketsProvider`, `watchUpcomingMatchesProvider`, `watchPendingSyncCountProvider`). Toute mise à jour locale ou issue d'une synchronisation rafraîchit automatiquement l'UI sans code impératif.
- **`AsyncNotifierProvider`** : Utilisé pour les commandes utilisateur (`PlaceTicketNotifier`, `CreateStrategyNotifier`, `TriggerBacktestNotifier`), gérant proprement les états `loading`, `data` et `error`.
- **Providers globaux transverses (`core/`)** :
  - `connectivityStatusProvider` : État réseau temps réel (`online`, `offline`, `reconnecting`).
  - `syncStateProvider` : État du moteur de synchronisation (`idle`, `syncing`, `error`, `pendingCount`, `lastSyncedAt`).
  - `authSessionProvider` : Utilisateur courant, token présent, abonnement actif et capacités autorisées.

---

## 5. Couche Réseau (Dio) & Sécurité Locale

### 5.1 Chaîne d'Intercepteurs Dio

| Ordre | Intercepteur | Responsabilité |
|---|---|---|
| 1 | `CorrelationIdInterceptor` | Génère un `X-Correlation-ID` (UUID v4) et injecte `X-Device-UUID` et `Accept-Language`. |
| 2 | `AuthTokenInterceptor` | Lit le Sanctum Bearer Token depuis `flutter_secure_storage` et ajoute `Authorization: Bearer <token>`. Sur réponse `401 Unauthorized`, purge la session sécurisée et redirige vers l'écran de connexion (sans effacer silencieusement la file de sync non envoyée tant que l'utilisateur peut se ré-authentifier). |
| 3 | `IdempotencyInterceptor` | Injecte l'en-tête `Idempotency-Key` sur toute requête `POST`/`PUT`/`PATCH` critique. |
| 4 | `RetryBackoffInterceptor` | Réessaie uniquement les erreurs réseau transitoires et codes `502`/`503`/`504` (jamais sur `400`/`401`/`403`/`422`) avec backoff exponentiel + jitter. |
| 5 | `ApiErrorMapperInterceptor` | Convertit les erreurs HTTP Laravel en exceptions typées (`QuotaExceededFailure`, `KickoffPassedFailure`, `OfflineNetworkFailure`). |

### 5.2 Stockage Sécurisé (`flutter_secure_storage`)
- Stocke exclusivement : le Sanctum Personal Access Token, le `device_uuid` enregistré côté serveur (`user_devices`), et les clés de chiffrement éventuelles.
- Utilise **Android Keystore** (`EncryptedSharedPreferences`) sur Android et **iOS Keychain** (`first_unlock_this_device`) sur iOS.
- Aucune donnée sensible (token, mot de passe) n'est jamais écrite dans `SharedPreferences`, dans SQLite en clair ou dans les logs de debug.

---

## 6. Persistance Locale (Drift / SQLite) & Background Workmanager

### 6.1 Base Drift
- Schéma typé en Dart générant des requêtes SQL vérifiées à la compilation.
- Stocke les montants virtuels et cotes sous forme de **`TEXT`** (représentation décimale exacte ex. `"1250.50"`, `"2.1500"`) et **jamais en `REAL`/`double`** afin d'éviter toute dérive d'arrondi flottant entre SQLite et MySQL.
- Stocke toutes les dates en entier epoch millisecondes UTC ou chaîne ISO 8601 UTC.

### 6.2 Orchestration Background (`Workmanager`)
- **Tâche périodique (`betlab_periodic_sync`)** : Planifiée toutes les 15 minutes (minimum OS sur Android/iOS) sous contrainte `NetworkType.connected` et `requiresBatteryNotLow: true`.
- **Tâche ponctuelle immédiate (`betlab_oneshot_sync`)** : Déclenchée dès qu'une mutation offline est ajoutée à `local_sync_queue` avec contrainte réseau `connected`, permettant à l'OS de vider la file dès le retour de la connectivité même si l'application est en arrière-plan.
- **Écouteur au premier plan (`connectivity_plus`)** : Déclenche immédiatement un cycle `push` → `pull` lorsque l'application revient au premier plan ou retrouve le réseau.

---

## 7. Architecture de Navigation Mobile

### 7.1 Navigation Principale (Bottom Navigation Bar — 5 Onglets)

| Onglet | Route | Contenu Principal |
|---|---|---|
| **Accueil** | `/dashboard` | Synthèse bankroll virtuelle, KPI clés (ROI, Yield, Winrate), statut de synchronisation, tickets actifs. |
| **Matchs** | `/sports` | Calendrier des matchs, filtres compétitions, statistiques d'équipes, cotes et ajout rapide au bet slip. |
| **Tickets** | `/tickets` | Bet slip virtuel, tickets ouverts, tickets `PENDING_SYNC`, historique des règlements (`WON`/`LOST`/`VOID`/`REJECTED`). |
| **Stratégies** | `/strategies` | Liste des stratégies, constructeur mobile simplifié, lancement et rapports de backtests. |
| **Profil** | `/profile` | Portefeuilles, gamification (challenges/badges), abonnement, préférences et centre de diagnostic de synchronisation. |

### 7.2 Navigation Secondaire & Modales
- **Bet Slip Persistant** : Accessible via bouton flottant/badge sur les écrans Matchs et Détail Match, ouvert en `DraggableScrollableSheet`.
- **Bannière Globale Offline / Sync** : Bandeau discret en haut d'écran indiquant `Hors ligne — X actions en attente de synchronisation` ou `Conflit détecté — Action requise` avec accès direct au journal des conflits.
- **Écrans secondaires (push stack)** : Détail Match & Cotes, Détail Portefeuille & Transactions, Rapport Complet Backtest (graphiques equity/drawdown adaptés tactile), Centre de Synchronisation & Conflits.
