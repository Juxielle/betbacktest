# BETLAB — Plateforme SaaS de Backtesting Quantitatif & Simulation Virtuelle de Paris Sportifs

> **Positionnement Légal & Produit Strict** : **BETLAB** (`BETLAB_APP_NAME=BETLAB`) est exclusivement une plateforme d'**entraînement virtuel** et d'**analyse quantitative (backtesting)** appliquée aux données sportives historiques et pré-match.  
> **Zéro argent réel** : aucun dépôt, aucun retrait, aucune mise monétaire réelle et aucun gain financier réel ne sont gérés sur la plateforme. Les seuls flux de paiement concernent exclusivement l'abonnement logiciel SaaS (plans `Free`, `Pro`, `Premium`).

---

## Vue d'Ensemble

BETLAB fournit aux analystes sportifs, parieurs récréatifs souhaitant se former sans risque et chercheurs quantitatifs un laboratoire rigoureux combinant :

1. **Simulation Virtuelle & Ledger Auditable** :
   - Bankrolls virtuelles isolées, calculées en précision exacte `DECIMAL(15,2)` / `DECIMAL(10,4)` via `bcmath` (zéro `FLOAT`).
   - Immutabilité des tickets validés et des snapshots de cotes (`odds_snapshots`) verrouillés à la validation.
   - Protection contre la concurrence par verrouillage pessimiste SQL (`SELECT ... FOR UPDATE`).
   - Règlement automatique (`won`, `lost`, `void` avec recalcul des combinés) et réconciliation comptable stricte.
2. **Moteur de Backtesting Quantitatif Anti-Biais** :
   - Exécution asynchrone par files Redis isolées (`RunBacktestJob`).
   - Garanties strictes **anti-look-ahead** et **anti-data-leakage** (interdiction formelle d'utiliser des données futures ou des cotes `captured_at >= kickoff_at`).
   - Validation **Walk-Forward** (In-Sample / Out-of-Sample), métriques canoniques (`ROI`, `Yield` hors `void`, `Max Drawdown` absolu et pourcentage, `Win Rate`, courbe d'équité).
   - Traçabilité explicite de l'origine des données (`verified_historical`, `live_provider`, `synthetic_dev`, `unavailable`).
3. **Écosystème Multi-Plateforme & Mobile Offline-First** :
   - **Web SPA** réactive pour l'analyse avancée et la visualisation (`Recharts`).
   - **Application Mobile Flutter** fonctionnant hors-ligne (`Drift SQLite`) avec synchronisation par lots idempotente (`client_uuid` / `Idempotency-Key`).

---

## Stack Technique

| Couche | Technologies Principales |
| :--- | :--- |
| **Backend (`backend/`)** | PHP 8.3 (`bcmath`), Laravel 12, MySQL 8.0 (InnoDB), Redis 7, Laravel Sanctum, Queues & Scheduler, Pest/PHPUnit, Larastan (Niveau 8), Laravel Pint |
| **Frontend Web (`web/`)** | React, TypeScript (`strict: true`), Vite, React Router, TanStack Query, Zustand, Tailwind CSS, Recharts, React Hook Form, Zod, Vitest, React Testing Library, Playwright |
| **Mobile (`mobile/`)** | Flutter 3.32+, Dart, Riverpod, Dio, Drift (SQLite), `flutter_secure_storage`, Workmanager, `flutter_test`, `integration_test` |
| **Infrastructure (`infrastructure/docker/`)** | Docker Compose (MySQL 8, MySQL Test `tmpfs`, Redis 7, PHP-FPM, Nginx, Queue Workers, Scheduler, Mailpit) |

---

## Structure du Dépôt

```text
betbacktest/
├── backend/                  # API REST /api/v1/* Laravel 12, moteurs simulation & backtest
├── web/                      # Application Web SPA React + TypeScript + Vite
├── mobile/                   # Application Mobile Flutter Offline-First
├── infrastructure/
│   └── docker/               # Stack Docker Compose (dev, tests, services)
├── docs/                     # Documentation technique & fonctionnelle complète (Phase 1)
│   ├── business/             # Vision produit, règles de gestion, tarifs, bankroll, stratégies
│   ├── architecture/         # Architecture globale, backend, web, mobile, offline, sync, ADRs
│   ├── database/             # MCD/MLD, schéma MySQL 8, migrations, index, précision DECIMAL
│   ├── api/                  # Conventions /api/v1, auth Sanctum, endpoints, erreurs, OpenAPI
│   ├── workflows/            # Workflows métier détaillés (auth, tickets, backtest, sync, billing)
│   ├── security/             # Politique de sécurité, RBAC vs abonnements, sessions, données
│   ├── testing/              # Stratégie QA, 14 scénarios métier critiques, intégration, perf
│   ├── deployment/           # Environnements, installation, .env, backups PITR, CI/CD
│   └── diagrams/             # Catalogue consolidé des 5 diagrammes Mermaid normatifs
└── README.md                 # Ce document
```

---

## Documentation Complète

Toute la documentation d'ingénierie, de conception métier, d'API, de sécurité, de tests et d'exploitation est centralisée dans **[docs/README.md](docs/README.md)** :

- **Point d'entrée Documentation** : [docs/README.md](docs/README.md)
- **Catalogue des Diagrammes (Architecture, Cas d'Utilisation, Classes, Séquences, ERD)** : [docs/diagrams/README.md](docs/diagrams/README.md)
- **Guide d'Installation Locale (Windows Laragon/Docker & Linux/macOS)** : [docs/deployment/installation.md](docs/deployment/installation.md)
- **Cas de Tests Métier Critiques (14 Scénarios Obligatoires)** : [docs/testing/cas-tests-metier.md](docs/testing/cas-tests-metier.md)

---

## Feuille de Route de Réalisation

| Phase | Contenu | Statut |
| :--- | :--- | :---: |
| **Phase 1 — Spécification & Architecture** | Documentation complète (8 domaines + 5 diagrammes normatifs + stratégie QA & Ops) | **En cours / Finalisée** |
| **Phase 2 — Socle Infrastructure & Backend** | Docker Compose, Laravel 12, migrations MySQL 8 (`DECIMAL`/UTC), Auth Sanctum, RBAC/Plans, Seeders `synthetic_dev` | Planifiée |
| **Phase 3 — Moteur Simulation & Ledger** | Bankrolls, tickets simples/combinés, verrouillage pessimiste, settlement automatique, tests de concurrence | Planifiée |
| **Phase 4 — Moteur Backtesting & Sync Mobile** | Stratégies DSL, `RunBacktestJob` anti-biais, Walk-Forward, KPIs, API Sync idempotente `/api/v1/sync/*` | Planifiée |
| **Phase 5 — Frontend Web & Mobile Flutter** | SPA React/TS complète (Recharts + E2E Playwright) + App Flutter Offline-First (Drift + Workmanager) | Planifiée |
| **Phase 6 — Durcissement, Perf & Production** | Tests de charge `k6`, audit sécurité, backups PITR vérifiés, déploiement CI/CD Zero-Downtime | Planifiée |

---

## Démarrage Rapide (Après initialisation Phase 2)

```powershell
# 1. Démarrer MySQL 8, MySQL Test et Redis via Docker
cd infrastructure\docker
docker compose up -d mysql mysql_test redis mailpit

# 2. Initialiser le Backend Laravel
cd ..\..\backend
composer install ; Copy-Item .env.example .env ; php artisan key:generate ; php artisan migrate:fresh --seed

# 3. Initialiser le Frontend Web
cd ..\web
npm ci ; Copy-Item .env.example .env.local ; npm run dev

# 4. Initialiser l'Application Mobile Flutter
cd ..\mobile
flutter pub get ; dart run build_runner build --delete-conflicting-outputs
```

Pour les instructions détaillées et la configuration complète des variables d'environnement, consulter [docs/deployment/installation.md](docs/deployment/installation.md) et [docs/deployment/configuration.md](docs/deployment/configuration.md).
