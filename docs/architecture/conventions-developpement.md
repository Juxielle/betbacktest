# Conventions de Développement & Standards d'Ingénierie — BETLAB

> **Portée** : Ensemble du monorepo (`backend/`, `web/`, `mobile/`, `docs/`)  
> **Objectif** : Garantir un code homogène, maintenable, vérifiable automatiquement en CI et conforme à l'architecture canonique.

---

## 1. Règle Doc-First (Documentation avant Code)

Toute modification structurante (nouvelle table ou colonne, nouvel endpoint `/api/v1/*`, nouvelle règle métier, changement de contrat de synchronisation ou ajout de variable de configuration) **DOIT** respecter l'ordre suivant :

1. Mettre à jour la documentation correspondante dans `docs/` (`database/`, `api/`, `architecture/`, `produit/`).
2. Implémenter les migrations, DTOs, services, endpoints et tests unitaires/d'intégration.
3. Mettre à jour les clients (`web/` et/ou `mobile/`) à partir du contrat OpenAPI mis à jour.
4. Faire valider la Pull Request incluant documentation + code + tests dans le même lot cohérent.

---

## 2. Standards Backend — PHP 8.3 & Laravel 12 (`backend/`)

### 2.1 Typage, Style et Analyse Statique
- **`declare(strict_types=1);`** obligatoire en première ligne de **chaque** fichier PHP.
- **Formatage** : PSR-12 appliqué automatiquement via **Laravel Pint** (`./vendor/bin/pint --test` bloquant en CI).
- **Analyse statique** : **PHPStan / Larastan niveau 8** minimum (`./vendor/bin/phpstan analyse` bloquant en CI).
- **Typage complet** : Tous les paramètres, types de retour et propriétés de classes doivent être explicitement typés (PHPDoc génériques `@var Collection<int, BettingTicket>` pour les collections et tableaux).

### 2.2 Conventions de Nommage PHP / Laravel

| Élément | Convention | Exemple |
|---|---|---|
| Classes / Interfaces / Traits / Enums | `PascalCase` | `PlaceVirtualTicketAction`, `SportsDataProviderInterface` |
| Backed Enums | `PascalCase` + suffixe `Enum` optionnel ou clair, valeurs `UPPER_SNAKE_CASE` ou `snake_case` alignées MySQL | `enum TicketStatus: string { case OPEN = 'OPEN'; }` |
| DTOs | `final readonly class` avec suffixe `Data` | `CreateTicketData`, `BacktestParametersData` |
| Actions | Verbe à l'infinitif + `Action` + méthode unique `execute(...)` | `SettleMatchTicketsAction` |
| Controllers | Ressource au singulier/pluriel + `Controller` (fin, sans logique métier) | `TicketController`, `BacktestRunController` |
| Form Requests | Action + Ressource + `Request` | `StoreTicketRequest`, `LaunchBacktestRequest` |
| API Resources | Entité + `Resource` / `Collection` | `TicketResource`, `BacktestResultResource` |
| Events / Listeners | Passé composé pour Events ; intention claire pour Listeners | `MatchFinished`, `QueueMatchSettlementListener` |
| Jobs | Verbe + cible + `Job` | `ExecuteStrategyBacktestJob` |
| Méthodes & variables | `camelCase` | `$initialBalance`, `calculateCombinedOdds()` |
| Routes API | `kebab-case`, noms de ressources au pluriel sous `/api/v1/` | `/api/v1/backtest-runs/{uuid}` |

### 2.3 Règles Critiques Backend
- **Zéro `float` financier** : Interdiction formelle d'utiliser `float` pour les mises, soldes, cotes, ROI, Yield ou Drawdown. Toujours utiliser `string` décimal + `App\Shared\Support\DecimalMath` (`bcmath`).
- **Horodatage** : Toujours utiliser `CarbonImmutable::now('UTC')` ou l'horloge injectable `ClockInterface` (jamais `date()` ni `now()` non immutable dans la logique de cutoff pour permettre les tests déterministes).
- **Transactions & Concurrence** : Toute mutation financière s'exécute dans `DB::transaction()` avec `lockForUpdate()` sur le portefeuille concerné et `DB::afterCommit()` pour les events/jobs.
- **Zéro secret en dur** : Toute clé API ou configuration passe par `config/betlab.php` et `config/services.php` (jamais d'appel `env()` en dehors du dossier `config/`).

---

## 3. Standards Frontend Web — React + TypeScript + Vite (`web/`)

### 3.1 Typage Strict & Qualité
- `tsconfig.json` en mode **`strict: true`**, `noUncheckedIndexedAccess: true`, `noImplicitReturns: true`.
- **Zéro `any`** : Interdiction d'utiliser `any` (règle ESLint `@typescript-eslint/no-explicit-any: "error"`). Utiliser `unknown` + type guard ou schéma Zod.
- **Lint & Format** : ESLint (flat config + plugins React Hooks, TanStack Query, Accessibility `jsx-a11y`) + Prettier obligatoires en CI.

### 3.2 Conventions de Nommage React / TypeScript

| Élément | Convention | Exemple |
|---|---|---|
| Composants React & fichiers composants | `PascalCase.tsx` | `EquityCurveChart.tsx`, `BetSlipDrawer.tsx` |
| Hooks personnalisés | `camelCase.ts` commençant par `use` | `useBacktestRunQuery.ts`, `useEntitlements.ts` |
| Stores Zustand | `camelCase.ts` suffixé `Store` | `betSlipStore.ts` → `useBetSlipStore` |
| Schémas Zod | `camelCase` suffixé `Schema` | `createStrategySchema` |
| Types / Interfaces | `PascalCase` (pas de préfixe `I`) | `BettingTicketDto`, `BacktestMetrics` |
| Montants / Cotes dans les DTOs | Alias de type `DecimalString = string` | `stake_amount: DecimalString` |
| Clés TanStack Query | Factory typée par feature (`*Keys`) | `backtestKeys.detail(uuid)` |

### 3.3 Règles Critiques Web
- Aucun appel `fetch`/`axios` direct dans un composant : tous les appels passent par `features/<feature>/api/` et TanStack Query.
- Aucune logique d'autorisation basée uniquement sur l'UI : les guards React servent à l'UX ; toute sécurité est assurée par le backend.
- Toutes les chaînes visibles par l'utilisateur passent par `useTranslation()` (`i18next`) — zéro texte métier codé en dur.

---

## 4. Standards Mobile — Flutter 3.32+ / Dart (`mobile/`)

### 4.1 Analyse Statique & Formatage
- **`dart analyze --fatal-infos --fatal-warnings`** bloquant en CI (`very_good_analysis` ou `flutter_lints` strict).
- **`dart format --set-exit-if-changed .`** obligatoire.
- Modèles immuables via **Freezed** (ou `equatable` + `copyWith` strict) avec `json_serializable` pour la sérialisation DTO.

### 4.2 Conventions de Nommage Dart / Flutter

| Élément | Convention | Exemple |
|---|---|---|
| Fichiers & répertoires | `snake_case.dart` | `place_virtual_ticket_usecase.dart` |
| Classes, Enums, Typedefs | `PascalCase` | `SyncOperationStatus`, `BettingTicketEntity` |
| Variables, méthodes, providers | `camelCase` | `watchPendingSyncCountProvider` |
| Entités Domain vs Modèles Data | Suffixes clairs ou séparation par dossier | `domain/entities/ticket.dart` vs `data/models/ticket_dto.dart` |
| Tables Drift | `PascalCase` pluriel | `CachedTickets`, `LocalSyncQueue` |

### 4.3 Règles Critiques Mobile
- Stocker les montants et cotes en `String` dans Drift et dans les DTOs (conversion numérique uniquement pour l'axe des graphiques visuels).
- Ne jamais bloquer le thread UI : les opérations Drift lourdes et le parsing JSON volumineux s'exécutent de manière asynchrone / via `Isolate.run` si nécessaire.
- Toute écriture offline doit impérativement créer son `client_uuid` (UUID v4) et son `idempotency_key` avant l'insertion dans `local_sync_queue`.

---

## 5. Conventions Git, Branches et Pull Requests

### 5.1 Stratégie de Branches (Trunk-Based léger)
- `main` : Branche de production, toujours déployable, protégée (interdiction de push direct).
- `develop` (optionnel en phase d'intégration) ou branches courtes depuis `main` :
  - `feat/<scope>-<slug>` (ex. `feat/backtesting-walk-forward-engine`)
  - `fix/<scope>-<slug>` (ex. `fix/sync-kickoff-cutoff-edge-case`)
  - `docs/<scope>-<slug>` (ex. `docs/database-odds-partitioning`)
  - `chore/<scope>-<slug>` (ex. `chore/ci-phpstan-level-8`)

### 5.2 Format des Commits (Conventional Commits)
```text
<type>(<scope>): <description imperative courte en minuscules>

[corps optionnel expliquant le pourquoi]

[footer optionnel: BREAKING CHANGE / Refs #123]
```
- **Types autorisés** : `feat`, `fix`, `docs`, `refactor`, `test`, `perf`, `chore`, `ci`, `build`.
- **Scopes recommandés** : `backend`, `web`, `mobile`, `sync`, `backtesting`, `simulation`, `database`, `docker`, `docs`.

### 5.3 Checklist Obligatoire avant Fusion d'une PR
1. CI verte intégrale :
   - Backend : `pint --test`, `phpstan`, `php artisan test` (Unit + Feature + Architecture).
   - Web : `eslint`, `tsc --noEmit`, `vitest run`, `vite build`.
   - Mobile : `dart format`, `dart analyze`, `flutter test`.
2. Documentation (`docs/`) et schéma OpenAPI mis à jour si le contrat ou le modèle change.
3. Aucune donnée sensible, clé API ou donnée synthétique injectée dans un seeder de production.
4. Revue par au moins un pair (code review orientée intégrité métier, concurrence, sécurité et performance SQL).
