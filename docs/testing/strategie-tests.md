# Stratégie Globale de Tests & Assurance Qualité — BETLAB

> **Plateforme** : BETLAB (`BETLAB_APP_NAME=BETLAB`) — Plateforme SaaS de backtesting quantitatif et de simulation virtuelle de paris sportifs (**zéro argent réel**, aucun dépôt, retrait ou gain réel).  
> **Portée** : Backend (`Laravel 12 / PHP 8.3`), Frontend Web (`React / TypeScript / Vite`), Application Mobile (`Flutter 3.32+ / Dart / Drift`), Infrastructure & CI/CD.  
> **Statut** : Document normatif — Phase 1 (Conception & Spécification).

---

## 1. Objectifs & Principes Fondamentaux

La crédibilité scientifique et produit de BETLAB repose sur deux garanties non négociables :
1. **Intégrité financière virtuelle absolue** : aucune balance virtuelle incohérente, aucun double débit lors de la synchronisation mobile, aucune erreur d'arrondi flottant (`DECIMAL(15,2)` pour les montants, `DECIMAL(10,4)` pour les cotes).
2. **Rigueur quantitative et anti-biais** : un backtest ne doit jamais consulter une donnée future (*look-ahead bias*) ni une cote post-coup d'envoi (*data leakage*), et la traçabilité de l'origine des données (`data_origin`) doit être garantie sur chaque calcul.

### Principes directeurs de la stratégie QA
- **Shift-Left Quality** : toute règle métier (`RG-XXX`) est traduite en test automatisé avant ou pendant l'implémentation.
- **Déterminisme absolu** : aucun test automatisé ne dépend d'une API externe tierce en temps réel ni de l'horloge système brute (usage systématique de `Carbon::setTestNow()`, horloges injectées en Dart/TS, fixtures figées).
- **Double moteur de base de données en test Backend** :
  - Tests unitaires purs : sans base de données (calculs mathématiques, moteurs de règles, value objects `Money` / `Odds`).
  - Tests d'intégration et de concurrence : **MySQL 8 réel obligatoire** (via conteneur Docker dédié en CI et en local) afin de valider le verrouillage pessimiste (`SELECT ... FOR UPDATE`), les contraintes `DECIMAL`, les index composites et l'isolation transactionnelle `READ COMMITTED` / `REPEATABLE READ`. SQLite in-memory est **interdit** pour les tests de concurrence et de transactions ledger.
- **Séparation stricte des origines de données** : les jeux de données de test portent exclusivement `data_origin = 'synthetic_dev'` ou des extraits figés `verified_historical` validés en fixture. Les seeders synthétiques sont bloqués en production.

---

## 2. Pyramide de Tests Multi-Couches

```mermaid
flowchart TB
    subgraph E2E["E2E & Parcours Critiques (10%)"]
        W_E2E["Web: Playwright (Parcours Auth, Ticket, Backtest, Paywall)"]
        M_E2E["Mobile: integration_test (Parcours Offline -> Sync -> Settlement)"]
    end

    subgraph INT["Tests d'Intégration & Contrats API (30%)"]
        B_INT["Backend: Feature Tests HTTP /api/v1/* + MySQL 8 + Redis + Queues"]
        W_INT["Web: Vitest + React Testing Library + MSW (Mocks Contrats API)"]
        M_INT["Mobile: flutter_test + Drift SQLite in-memory + Dio Interceptor Mocks"]
    end

    subgraph UNIT["Tests Unitaires & Domaine Métier (60%)"]
        B_UNIT["Backend: Pest / PHPUnit (Math DECIMAL, Ledger, Settlement, Backtest Engine, Anti-Bias)"]
        W_UNIT["Web: Vitest (Formateurs DECIMAL, Schemas Zod, Stores Zustand, Hooks)"]
        M_UNIT["Mobile: flutter_test (Providers Riverpod, Calculs locaux, Queue de Sync)"]
    end

    UNIT --> INT
    INT --> E2E
```

### Répartition cible par couche

| Couche | Backend (`backend/`) | Web (`web/`) | Mobile (`mobile/`) |
| :--- | :--- | :--- | :--- |
| **Unitaire (60%)** | Pest / PHPUnit (Domaine, Value Objects, Calculs ROI/Yield/Drawdown, Anti-Look-Ahead) | Vitest (Helpers DECIMAL, Zod schemas, Zustand stores, utils graphiques) | `flutter_test` (Riverpod notifiers, modèles Freezed, logique offline) |
| **Intégration (30%)** | Pest Feature Tests + MySQL 8 + Redis + `Queue::fake()` / Worker réel | Vitest + React Testing Library + MSW (Mock Service Worker) | `flutter_test` + Drift `NativeDatabase.memory()` + Dio mocké |
| **E2E / Parcours (10%)** | Scénarios multi-services (HTTP + Worker Queue + Scheduler + Concurrence) | Playwright (Chromium + Firefox) contre backend de test | Flutter `integration_test` (émulateur Android / simulateur iOS) |
| **Statique & Lint** | Larastan (PHPStan niveau 8), Laravel Pint, Composer Audit | TypeScript `strict: true`, ESLint, Prettier, `npm audit` | `dart analyze --fatal-infos`, `dart format --set-exit-if-changed` |

---

## 3. Outillage & Configuration par Composant

### 3.1 Backend (`backend/` — PHP 8.3 / Laravel 12)
- **Framework de test** : **Pest 3** (construit sur PHPUnit 11) pour une syntaxe expressive, des datasets paramétrés et l'exécution parallèle (`php artisan test --parallel`).
- **Base de données de test** :
  - Base dédiée `betlab_testing` sur **MySQL 8.0** (conteneur Docker `mysql_test` en `tmpfs` pour des exécutions rapides sans sacrifier la fidélité SQL).
  - Trait `RefreshDatabase` pour les tests HTTP standards ; `DatabaseTruncation` obligatoire pour les tests de concurrence multi-processus (`SELECT ... FOR UPDATE`), car `RefreshDatabase` encapsule le test dans une transaction unique invisible par une seconde connexion.
- **Redis & Queues** :
  - Base logique Redis dédiée (`REDIS_DB=2`, `REDIS_CACHE_DB=3`) purgée entre suites.
  - Tests unitaires de jobs : `Queue::fake()` et `Bus::fake()`.
  - Tests d'intégration de backtesting : driver `sync` ou worker dédié sur file `backtests_test`.
- **Analyse statique & Qualité** :
  - **Larastan / PHPStan niveau 8** (détection stricte des types nullable, interdiction des casts `float` sur les DTO financiers via règles PHPStan personnalisées).
  - **Laravel Pint** (preset PSR-12 / Laravel strict).

### 3.2 Frontend Web (`web/` — React / TypeScript / Vite)
- **Unitaires & Composants** : **Vitest** + **React Testing Library (RTL)** + `@testing-library/user-event`.
- **Simulation API** : **MSW (Mock Service Worker)** alimenté par des contrats JSON alignés sur la spécification OpenAPI `/api/v1/*`.
- **End-to-End** : **Playwright** exécuté sur build de prévisualisation relié à un backend de test ensemencé par `SyntheticTestDataset`.
- **Vérification stricte** :
  - `tsc --noEmit` en mode `strict: true` (`noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`).
  - Tests d'accessibilité automatisés (`@axe-core/playwright`) sur les écrans clés (création de ticket, tableau de bord bankroll, résultats backtest).

### 3.3 Application Mobile (`mobile/` — Flutter 3.32+ / Dart)
- **Unitaires & Widgets** : `flutter_test` + `mocktail` + `riverpod` (`ProviderContainer` isolé).
- **Persistance locale Offline-First** : tests Drift exécutés avec `NativeDatabase.memory()` pour vérifier les migrations SQLite, l'insertion des tickets locaux, la queue de synchronisation (`sync_queue`) et la résolution des conflits.
- **Réseau & Synchronisation** : intercepteurs `Dio` mockés (simulation `SocketException`, timeout `504`, `409 Conflict`, `422 Unprocessable Entity`, `429 Too Many Requests`, rejeu idempotent via `client_uuid`).
- **Sécurité locale** : mocks de `flutter_secure_storage` vérifiant la purge totale des tokens Sanctum au logout ou sur `401 Unauthenticated`.
- **Tests d'intégration** : `integration_test` couvrant les transitions `Online -> Offline -> Création de tickets -> Reconnexion -> Sync batch -> Règlement`.

---

## 4. Stratégie de Jeux de Données Reproductibles (`SyntheticTestDataset`)

Aucun test ne doit générer des nombres aléatoires non déterministes (`rand()`, `faker()` non seedé) pour les assertions financières ou statistiques.

### 4.1 Catalogue des fixtures canoniques

| Fixture / Seeder | `data_origin` | Contenu & Usage | Autorisé en Prod ? |
| :--- | :--- | :--- | :--- |
| `SyntheticTestDataset` | `synthetic_dev` | 2 saisons complètes de football (760 matchs déterministes, scores connus, 3 snapshots de cotes pré-match + 1 snapshot post-kickoff piège, marchés `1X2`, `OVER_UNDER_2_5`, `BTTS`), 5 profils utilisateurs (Free, Pro, Premium, Analyst, Admin), bankrolls à `1000.00`. | **NON (Hard-block)** |
| `EdgeCaseMatchesFixture` | `synthetic_dev` | Matchs reportés (`postponed`), annulés (`cancelled`), en cours (`live`), terminés (`finished`), cotes extrêmes (`1.0100`, `50.0000`), combinaisons partielles avec jambes annulées (`void`). | **NON (Hard-block)** |
| `AntiLeakageTrapFixture` | `synthetic_dev` | Matchs avec cotes `captured_at` à `kickoff - 60s`, `kickoff`, et `kickoff + 1s`, plus un match futur `T + 7 jours` pour valider l'étanchéité anti-look-ahead. | **NON (Hard-block)** |
| `HistoricalGoldenSample` | `verified_historical` | Extrait figé et anonymisé/vérifié de 100 matchs réels avec métriques ROI, Yield, Max Drawdown pré-calculées à la main (golden values) pour tests de non-régression mathématique. | Lecture seule (CI/Staging) |

### 4.2 Garde-fou anti-fuite de données synthétiques en production
Une règle d'exécution stricte (`RG-DATA-01`) empêche tout seeder de test ou de développement de tourner en production :
- Chaque seeder synthétique vérifie `if (app()->isProduction()) { throw new \RuntimeException('Synthetic seeders are strictly forbidden in production.'); }`.
- Un test unitaire dédié vérifie que cette exception est levée lorsque `APP_ENV=production`.
- Toutes les lignes insérées par un seeder de test ont obligatoirement `data_origin = 'synthetic_dev'`.

---

## 5. Couverture de Code & Portes de Qualité CI/CD (Quality Gates)

Une Pull Request ne peut être fusionnée dans `main` que si **100 % des portes de qualité** passent sans exception.

### 5.1 Objectifs de couverture

| Module / Couche | Couverture Lignes (Min) | Couverture Branches (Min) | Exigence Critique |
| :--- | :---: | :---: | :--- |
| **Backend — Domaine Financier (Bankroll, Ledger, Settlement)** | **95 %** | **90 %** | 100 % des 14 scénarios métier critiques passants |
| **Backend — Moteur de Backtesting & Anti-Bias** | **95 %** | **90 %** | 0 tolérance sur look-ahead / data-leakage |
| **Backend — Global (`app/`)** | **85 %** | **75 %** | Larastan niveau 8 : 0 erreur |
| **Web — Logique métier, Stores, Validateurs Zod** | **85 %** | **80 %** | `tsc --noEmit` : 0 erreur |
| **Web — Global (`src/`)** | **75 %** | **70 %** | Playwright E2E critiques : 100 % verts |
| **Mobile — Repositories, Drift DAOs, Sync Engine** | **90 %** | **85 %** | Tests d'idempotence et reprise offline : 100 % verts |
| **Mobile — Global (`lib/`)** | **75 %** | **70 %** | `dart analyze --fatal-infos` : 0 avertissement |

### 5.2 Pipeline de vérification automatique (CI Gates)

```mermaid
flowchart LR
    PR["Pull Request / Push"] --> S1["Stage 1: Lint & Static Analysis (Pint, Larastan L8, ESLint, TSC, Dart Analyze)"]
    S1 --> S2["Stage 2: Unit Tests (Pest Unit, Vitest, flutter_test)"]
    S2 --> S3["Stage 3: Integration & Concurrency (Pest + MySQL 8 + Redis, RTL+MSW, Drift SQLite)"]
    S3 --> S4["Stage 4: Security & Audit (Composer/NPM Audit, Secret Scan, Anti-Float Check)"]
    S4 --> S5["Stage 5: E2E & Smoke Tests (Playwright + Mobile Integration)"]
    S5 --> MERGE["Eligible Merge vers main"]
```

### 5.3 Contrôles automatisés spécifiques à BETLAB
1. **Détection statique anti-`float`** : règle PHPStan / grep CI interdisant les colonnes `float`/`double` dans les migrations `database/migrations/` et les casts `(float)` sur `stake`, `balance`, `odds`, `payout`, `pnl`, `roi`, `yield`, `drawdown`.
2. **Vérification des schémas UTC** : assertion que toutes les dates sérialisées par `/api/v1/*` respectent le format ISO 8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`).
3. **Audit de séparation RBAC vs Abonnement** : test vérifiant qu'aucun endpoint premium n'est protégé uniquement côté client (Web/Mobile) et que le serveur renvoie toujours `403` avec `error.code = "PLAN_UPGRADE_REQUIRED"`.
4. **Détection N+1** : `Model::preventLazyLoading(!app()->isProduction())` activé en environnement `testing` pour faire échouer immédiatement toute requête Eloquent générant un problème N+1.

---

## 6. Gestion des Anomalies & Non-Régression

- **Politique Bug -> Test** : tout bug identifié en staging ou production fait l'objet d'un test de non-régression écrit et validé en échec avant l'application du correctif.
- **Sévérité bloquante (P0 / Blocker)** : toute régression sur les 14 scénarios critiques (cf. [cas-tests-metier.md](file:///c:/laragon/www/betbacktest/docs/testing/cas-tests-metier.md)), faille d'autorisation RBAC/Plan, fuite de données inter-utilisateurs (IDOR) ou dérive de précision `DECIMAL` bloque immédiatement toute mise en production.
- **Matrice de traçabilité** : chaque cas de test `TC-XXX` référence explicitement la règle métier (`RG-XXX`), l'endpoint API ou le composant UI/Mobile couvert, et le fichier de test automatisé correspondant.
