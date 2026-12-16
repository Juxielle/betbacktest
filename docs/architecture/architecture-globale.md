# Architecture Globale — BETLAB

> **Statut** : Référence Canonique v1.0  
> **Portée** : Plateforme SaaS internationale de backtesting quantitatif et de simulation virtuelle de paris sportifs  
> **Principe absolu** : Zéro argent réel — aucune fonctionnalité de dépôt, retrait, paiement de gains ou mise réelle.

---

## 1. Vision Architecturale

BETLAB adopte une architecture **API-First** centrée autour d'un **Monolithe Modulaire Laravel 12** servant de source unique de vérité métier (*Single Source of Truth*) pour trois surfaces applicatives indépendantes :

1. **Client Web Utilisateur & Administration (`web/`)** : Application SPA React + TypeScript strict + Vite destinée à l'analyse quantitative approfondie, au constructeur de stratégies, au backtesting avancé et à la console d'administration SaaS.
2. **Client Mobile Offline-First (`mobile/`)** : Application native cross-plateforme Flutter 3.32+ (iOS & Android) dotée d'une base SQLite locale (Drift) et d'un moteur de synchronisation incrémentale bidirectionnelle.
3. **API REST Centrale & Moteur Quantitatif (`backend/`)** : Unique détenteur des règles métier, de la valorisation financière virtuelle, du règlement des tickets (*settlement*), du moteur de backtesting *point-in-time*, du contrôle d'accès RBAC et de l'application des quotas d'abonnement.

### 1.1 Structure du Monorepo

```text
c:\laragon\www\betbacktest\
├── backend/                 # PHP 8.3 + Laravel 12 + MySQL 8 + Redis + Sanctum + Queues + OpenAPI
├── web/                     # React + TypeScript strict + Vite + TanStack Query + Zustand + Tailwind + Recharts
├── mobile/                  # Flutter 3.32+ + Clean Architecture + Riverpod + Dio + Drift/SQLite + Workmanager
├── docs/                    # Documentation produit, architecture, BDD, API, sécurité, tests, déploiement
├── infrastructure/
│   └── docker/              # Dockerfiles, docker-compose (dev/staging/prod), Nginx, Supervisor
└── README.md                # Point d'entrée technique du projet
```

### 1.2 Invariants Architecturaux Non Négociables

| ID | Règle d'Architecture | Justification |
|---|---|---|
| **RG-ARCH-01** | **Zéro duplication de logique métier** dans `web/` et `mobile/` | Les clients effectuent uniquement des validations UX rapides et l'affichage. Toute autorisation, calcul de cotes combinées, déduction/crédit de bankroll virtuelle, règlement de ticket, exécution de backtest et vérification de quota s'exécute exclusivement sur `backend/`. |
| **RG-ARCH-02** | **Monolithe Modulaire (11 Domaines)** — aucun microservice prématuré | Garantit la cohérence transactionnelle ACID (ex. débit de `portfolios` + création de `betting_tickets` + écriture de `portfolio_transactions` dans une même transaction MySQL), réduit la latence réseau et simplifie le déploiement. |
| **RG-ARCH-03** | **Précision arithmétique stricte** | Zéro `FLOAT`/`DOUBLE` pour les montants virtuels, cotes ou métriques financières. MySQL utilise `DECIMAL(15,2)` et `DECIMAL(10,4)` ; PHP utilise `bcmath` / Value Objects immuables. |
| **RG-ARCH-04** | **Horodatage UTC intégral** | Toutes les colonnes temporelles sont stockées en UTC (`DATETIME(3)` / `TIMESTAMP`), transmises en ISO 8601 UTC (`2026-05-10T18:30:00.000Z`) et converties dans le fuseau local uniquement côté affichage client. |
| **RG-ARCH-05** | **Traçabilité de l'origine des données (`data_origin`)** | Toute donnée sportive ou de cote porte explicitement sa provenance (`live_provider`, `verified_historical`, `synthetic_dev`, `manual_admin`) afin de ne jamais confondre un jeu de test synthétique avec des données historiques réelles. |
| **RG-ARCH-06** | **Configuration de marque centralisée** | Le nom de marque est injecté via `config/betlab.php` (`BETLAB_APP_NAME=BETLAB`) et exposé dans l'endpoint de configuration publique. |

---

## 2. Topologie Système Globale

```mermaid
flowchart TB
    subgraph Clients["Couche Clients (Presentation & Cache)"]
        WebApp["Web App SPA\n(React + TS + Vite)\nUtilisateurs & Back-Office Admin"]
        MobileApp["Mobile App Offline-First\n(Flutter 3.32+ / Dart)\nDrift SQLite + Workmanager"]
    end

    subgraph Edge["Couche Edge & Securite"]
        CDN["CDN / WAF\n(TLS 1.3, DDoS, Cache Assets)"]
        Nginx["Reverse Proxy Nginx\n(Rate Limiting, Compression, Routing)"]
    end

    subgraph Backend["Monolithe Modulaire Laravel 12 (PHP 8.3)"]
        ApiNodes["API HTTP Nodes\n(/api/v1/* - Sanctum Auth)\n11 Domaines Metier"]
        Scheduler["Laravel Scheduler\n(Cron 1 min)\nSync Sports/Odds, Settlement, Quotas"]
        WorkersFast["Queue Workers: high & default\n(Notifications, Sync, Settlement, Webhooks)"]
        WorkersQuant["Queue Workers: backtesting\n(Moteur Quantitatif & Walk-Forward)"]
    end

    subgraph DataLayer["Persistance & Cache"]
        MySQL["MySQL 8.0 Primary\n(InnoDB, ACID, Partitionnement)\nRead Replica (Scalabilite)"]
        Redis["Redis 7 Cluster\n(Cache, Queues, Rate Limits, Locks)"]
        ObjectStorage["Stockage Objet S3-Compatible\n(Exports CSV/PDF, Factures, Backups)"]
    end

    subgraph External["Fournisseurs Externes (Interfaces Decouplees)"]
        SportsAPI["Sports Data Provider\n(Matchs, Stats, Classements)"]
        OddsAPI["Odds Data Provider\n(Cotes Pre-Match & Historiques)"]
        BillingAPI["Payment Provider\n(Stripe / Webhooks Abonnements SaaS)"]
        MailPush["Email & Push Providers\n(SMTP/SES, FCM/APNs)"]
    end

    WebApp -->|"HTTPS / JSON (Cookies Sanctum SPA)"| CDN
    MobileApp -->|"HTTPS / JSON (Bearer Device Token + Sync)"| CDN
    CDN --> Nginx
    Nginx --> ApiNodes

    ApiNodes --> MySQL
    ApiNodes --> Redis
    ApiNodes --> ObjectStorage

    Scheduler --> Redis
    Redis --> WorkersFast
    Redis --> WorkersQuant

    WorkersFast --> MySQL
    WorkersFast --> ObjectStorage
    WorkersQuant --> MySQL
    WorkersQuant --> Redis

    WorkersFast -->|"Adapters"| SportsAPI
    WorkersFast -->|"Adapters"| OddsAPI
    ApiNodes -->|"Webhooks Signes"| BillingAPI
    WorkersFast --> MailPush
```

---

## 3. Les 11 Domaines Métier du Monolithe

Chaque domaine est isolé dans `backend/app/Domains/<Domain>/` et possède des frontières claires :

| # | Domaine | Responsabilité Principale |
|---|---|---|
| 1 | `Identity` | Authentification (Sanctum SPA & Mobile), profils, préférences, appareils, RBAC (`roles`, `permissions`), sécurité de session. |
| 2 | `Subscription` | Plans SaaS (`FREE`, `PRO`, `ELITE`, `ENTERPRISE`), matrice de fonctionnalités, abonnements, factures, coupons, webhooks paiement (abonnements logiciels uniquement, jamais de jeu d'argent). |
| 3 | `Sports` | Référentiel sportif international : sports, pays, compétitions, saisons, stades, équipes, joueurs, matchs, statistiques de match, classements et logs d'ingestion. |
| 4 | `Odds` | Bookmakers, fournisseurs de cotes, marchés (`1X2`, `OVER_UNDER`, `BTTS`, `ASIAN_HANDICAP`, etc.), sélections et historiques temporels `odds_snapshots`. |
| 5 | `Bankroll` | Portefeuilles virtuels multi-stratégies (`portfolios`), ledger immuable `portfolio_transactions`, calcul de solde, drawdown et protections contre les soldes négatifs. |
| 6 | `Simulation` | Création et validation de tickets virtuels (`SIMPLE`, `COMBINED`, `SYSTEM`), `virtual_bets`, règlement automatisé (`ticket_settlements`) et contrôle strict du *kickoff cutoff*. |
| 7 | `Strategy` | Modélisation déclarative de stratégies quantitatives via groupes logiques (`AND`/`OR`) et conditions typées, gestion du versioning et comparaison multi-stratégies. |
| 8 | `Backtesting` | Moteur d'exécution historique *point-in-time* (`strategy_runs`), calcul de métriques quantitatives (ROI, Yield, Max Drawdown, Sharpe, Expectancy, Profit Factor, Walk-Forward) et génération des `backtest_bets`. |
| 9 | `Gamification` | Challenges virtuels, classements, badges, objectifs pédagogiques d'apprentissage et progression utilisateur. |
| 10 | `Synchronization` | Protocole Offline-First mobile : gestion des `sync_devices`, file serveur `sync_operations`, idempotence par `client_uuid`, delta pull par curseur et résolution de conflits. |
| 11 | `Administration` | Back-office SaaS : piste d'audit (`audit_logs`), paramètres système (`system_settings`), notifications, journal d'activité (`user_activities`), pages de contenu et supervision des jobs. |

---

## 4. Topologie des Flux et Isolation des Charges

### 4.1 Séparation des Files de Traitement (Redis Queues)

Afin qu'un backtest lourd portant sur 50 000 matchs historiques ne dégrade jamais la latence des requêtes API interactives ni le règlement des tickets, les files Redis sont strictement cloisonnées par priorité et profil de ressources :

| File Redis | Workers dédiés | SLA cible | Jobs exécutés |
|---|---|---|---|
| `critical` | Pool A (haute priorité) | < 2 s | Webhooks de facturation, notifications critiques de sécurité, invalidation de sessions. |
| `settlement` | Pool A | < 10 s | Règlement automatique des tickets après passage d'un match en `FINISHED`, recalcul des soldes et métriques de portefeuille. |
| `sync` | Pool A | < 30 s | Ingestion périodique des fournisseurs `Sports` et `Odds`, traitement de lots de synchronisation lourds. |
| `backtesting` | Pool B (CPU/RAM dédiés) | Asynchrone (suivi par polling/SSE) | Exécution des `strategy_runs`, calculs Walk-Forward, génération d'exports CSV/PDF volumineux. |
| `default` | Pool A | < 30 s | Emails transactionnels, calcul de badges/gamification, nettoyage périodique, agrégations analytiques. |

### 4.2 Stratégie de Cache Multi-Niveaux

| Couche | Technologie | Données mises en cache | Invalidation |
|---|---|---|---|
| **L1 — Client Web** | TanStack Query | Catalogues sports/compétitions, détails de match, dashboards, résultats de backtest terminés | `staleTime` par domaine (30s pour cotes actives, 15 min pour référentiel, infini pour backtests terminés) + invalidation sur mutation. |
| **L1 — Client Mobile** | Drift SQLite | Référentiel sportif, matchs récents/à venir, snapshots de cotes, portefeuilles, tickets, stratégies, résultats de backtests | Synchronisation incrémentale `GET /api/v1/sync/pull?cursor=...`. |
| **L2 — Serveur API** | Redis 7 | Matrice des plans/quotas (`plan_features`), permissions RBAC par utilisateur, catalogue sports/marchés, résultats agrégés de tableaux de bord | Clés taguées/versionnées invalidées par Domain Events (`PlanUpdated`, `MatchFinished`, `RolePermissionsChanged`). |
| **L3 — Stockage** | MySQL 8 InnoDB Buffer Pool | Tables partitionnées (`odds_snapshots`, `backtest_bets`), index composites couvrants | Native InnoDB + lecture sur Replica pour requêtes analytiques lourdes. |

---

## 5. Trajectoire de Scalabilité

L'architecture est conçue pour démarrer avec un coût opérationnel maîtrisé (Phase 1) et monter en charge sans réécriture (Phases 2 et 3) :

| Palier | Volumétrie Cible | Topologie Infrastructure | Évolutions Clés |
|---|---|---|---|
| **Phase 1 — Lancement (MVP / V1)** | 1 000 – 15 000 utilisateurs actifs, < 200 backtests/heure | 1–2 nœuds API PHP-FPM/Nginx, 1 nœud Worker (Supervisor), 1 MySQL 8 managé, 1 Redis 7, Stockage S3 | Monolithe modulaire pur, partitionnement mensuel de `odds_snapshots`, files Redis séparées. |
| **Phase 2 — Croissance SaaS** | 15 000 – 150 000 utilisateurs, 2 000 backtests/heure | Autoscaling horizontal des nœuds API (stateless derrière Load Balancer), pool dédié de workers `backtesting`, MySQL Primary + 1 Read Replica, Redis Cluster | Routage des lectures du moteur de backtesting vers le Read Replica MySQL ; Laravel Octane (Swoole/RoadRunner) optionnel sur les endpoints à fort trafic. |
| **Phase 3 — Échelle Internationale** | > 150 000 utilisateurs, multi-régions, backtests haute fréquence | API multi-AZ, Read Replicas régionaux, extraction éventuelle du worker `Backtesting` en service de calcul spécialisé (PHP/Rust/Go) consommant la même file Redis et les mêmes contrats DTO | Grâce à l'isolation stricte du domaine `Backtesting` et à ses DTO contractuels, seul le moteur d'exécution peut être déporté sans casser le reste du monolithe. |

---

## 6. Sécurité, Conformité et Observabilité Transverses

- **Sécurité réseau** : TLS 1.3 obligatoire, HSTS, CORS strict limité aux origines Web configurées, en-têtes CSP/X-Frame-Options/X-Content-Type-Options.
- **Authentification duale** : Laravel Sanctum en mode *SPA stateful cookies* (CSRF + SameSite=Lax + HttpOnly) pour `web/`, et *Personal Access Tokens* scopés par appareil (`user_devices`) avec stockage chiffré (`flutter_secure_storage`) pour `mobile/`.
- **Séparation RBAC vs Abonnement** : Un rôle (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`) définit les droits fonctionnels d'administration/support ; un abonnement (`FREE`, `PRO`, `ELITE`, `ENTERPRISE`) définit les quotas et capacités analytiques. Les deux axes sont évalués indépendamment.
- **Observabilité** : Logs structurés JSON avec `correlation_id` propagé de Nginx → API → Queue Jobs → Logs de synchronisation ; métriques Prometheus/OpenTelemetry (latence P95 par route, profondeur des files Redis, taux d'erreur des providers externes, durée moyenne des `strategy_runs`) ; healthchecks `/api/v1/health` et `/api/v1/health/deep`.
- **Avertissement réglementaire et éthique** : Toutes les interfaces affichent clairement la nature 100 % virtuelle et pédagogique de la plateforme ; aucune donnée de carte bancaire liée à des paris n'existe (les paiements éventuels concernent exclusivement l'abonnement logiciel SaaS via prestataire certifié PCI-DSS).
