# Architecture Web — React + TypeScript + Vite

> **Stack** : React 18/19 · TypeScript (strict) · Vite · React Router v6/v7 · TanStack Query v5 · Zustand · Tailwind CSS · Recharts · React Hook Form + Zod · i18next  
> **Répertoire racine** : `web/`

---

## 1. Principes Directeurs de l'Application Web

L'application Web BETLAB est une **plateforme d'analyse quantitative financière appliquée au sport**. Son architecture frontend vise :

1. **Zéro logique métier critique côté client** : Les formulaires calculent des aperçus purement indicatifs (ex. cote combinée estimée pour l'UX), mais seul le backend fait foi lors de la soumission (`POST /api/v1/tickets`, `POST /api/v1/strategies/{uuid}/runs`, etc.).
2. **Architecture Feature-Sliced (par domaine fonctionnel)** : Chaque module métier est autonome, testable et aligné sur les domaines du backend.
3. **Séparation stricte Server State vs Client UI State** :
   - **TanStack Query** gère 100 % des données provenant de l'API (cache, revalidation, pagination, mutations, polling des runs de backtest).
   - **Zustand** gère uniquement l'état UI transitoire et local (panier de sélections du ticket en cours de rédaction, état de la barre latérale, filtres temporaires d'affichage, préférences de thème/densité).
4. **Identité visuelle Dark Premium Quantitative** : Esthétique inspirée des terminaux financiers et outils d'analytics modernes (lisibilité haute densité, chiffres tabulaires `tabular-nums`, contraste WCAG AA, mode sombre par défaut avec option mode clair).

---

## 2. Structure des Répertoires (`web/src/`)

```text
web/
├── public/
├── src/
│   ├── app/                         # Bootstrap de l'application
│   │   ├── App.tsx
│   │   ├── providers/               # QueryProvider, AuthProvider, ThemeProvider, I18nProvider, ToastProvider
│   │   └── router/                  # Routes publiques, protegees, et module Admin lazy-loaded
│   ├── design-system/               # Composants UI purs (agnostiques du metier)
│   │   ├── tokens/                  # Palette, typographie, espacements, rayons, elevations
│   │   ├── primitives/              # Button, Input, Select, Badge, Card, Modal, Drawer, Tabs, Tooltip
│   │   ├── data-display/            # DataTable (tri/filtres/pagination), KpiStatCard, EmptyState, Skeleton
│   │   └── charts/                  # Wrappers Recharts (EquityCurveChart, DrawdownChart, MonthlyRoiHeatmap, DistributionBarChart)
│   ├── shared/                      # Utilitaires transverses
│   │   ├── api/                     # Client Axios (withCredentials: true, CSRF Sanctum, intercepteur 401/403/429)
│   │   ├── types/                   # Types API generiques (PaginatedResponse, ApiError, DataOrigin, DecimalString)
│   │   ├── hooks/                   # useDebounce, usePagination, useEntitlements, useMediaQuery
│   │   ├── utils/                   # formatCurrency, formatOdds, formatPercent, formatUtcToLocal
│   │   └── i18n/                    # Configuration i18next + namespaces (common, auth, simulation, backtesting, admin)
│   └── features/                    # Modules fonctionnels (alignes sur le backend)
│       ├── auth/                    # Login, Register, Reset Password, MFA/Sessions
│       ├── dashboard/               # Vue synthetique bankroll, performances, activite recente
│       ├── sports/                  # Explorateur matchs, filtres competitions, stats equipes, historique cotes
│       ├── bankroll/                # Gestion des portefeuilles virtuels, journal des transactions, equity curve
│       ├── simulation/              # Slip de pari virtuel (Zustand), tickets ouverts/regles, detail settlement
│       ├── strategies/              # Constructeur visuel de regles (AND/OR), bibliotheque, comparaison
│       ├── backtesting/             # Lancement de runs, suivi temps reel, rapport quantitatif complet, Walk-Forward
│       ├── gamification/            # Challenges, classements, badges, parcours pedagogiques
│       ├── billing/                 # Plans SaaS, comparaison quotas, abonnement, factures, coupons
│       ├── settings/                # Profil, preferences (fuseau horaire, format cotes, langue), appareils connectes
│       └── admin/                   # Back-office SaaS completement separe et lazy-loaded (RBAC garde)
└── tests/                           # Vitest + React Testing Library + MSW (Mock Service Worker) + Playwright E2E
```

### Anatomie Interne d'une Feature (`src/features/backtesting/`)

```text
src/features/backtesting/
├── api/                             # Fonctions d'appel HTTP + cles TanStack Query (backtestKeys, useBacktestRunQuery)
├── components/                      # Composants specifiques (BacktestMetricsGrid, WalkForwardTable, RunStatusBanner)
├── pages/                           # Pages montees par le router (BacktestListPage, BacktestReportPage)
├── schemas/                         # Schemas de validation Zod pour les formulaires
├── stores/                          # Store Zustand local si necessaire (ex. selection de runs a comparer)
└── types/                           # DTOs TypeScript alignes sur OpenAPI
```

---

## 3. Architecture de l'État et des Flux de Données

```mermaid
flowchart LR
    UI["Composants React\n(Features & Design System)"]
    Forms["React Hook Form + Zod\n(Validation UX)"]
    TQ["TanStack Query v5\n(Server State & Cache)"]
    Zustand["Zustand Stores\n(UI & Bet Slip Draft)"]
    ApiClient["Axios HTTP Client\n(Sanctum Cookie + CSRF)"]
    Backend["Laravel API /api/v1/*"]

    UI --> Forms
    Forms -->|"onSubmit (DTO valide)"| TQ
    UI -->|"Lecture / Mutations UI"| Zustand
    UI -->|"useQuery / useMutation"| TQ
    TQ --> ApiClient
    ApiClient -->|"HTTPS JSON"| Backend
```

### 3.1 Politique TanStack Query

| Catégorie de Données | `staleTime` | Stratégie de Rafraîchissement |
|---|---|---|
| Référentiel (`sports`, `competitions`, `markets`) | 15 min | Refetch manuel ou sur changement de session. |
| Matchs à venir & `odds_snapshots` récents | 30 s | `refetchOnWindowFocus: true`. |
| Portefeuilles & tickets actifs | 15 s | Invalidation immédiate après `usePlaceTicketMutation` ou `useCreatePortfolioMutation`. |
| Statut d'un `strategy_run` en cours (`QUEUED`/`RUNNING`) | 0 ms | `refetchInterval: 2000` (polling automatique arrêté dès `COMPLETED`, `FAILED` ou `CANCELLED`). |
| Rapport d'un `strategy_run` terminé (`COMPLETED`) | `Infinity` | Donnée immuable ; mise en cache durable sans refetch inutile. |
| Profil, rôle RBAC & droits d'abonnement (`/auth/me`) | 5 min | Invalidé après changement de plan, coupon ou déconnexion. |

### 3.2 Stores Zustand Autorisés

- `useBetSlipStore` : Sélections ajoutées au ticket virtuel avant envoi (persisté dans `sessionStorage` uniquement, purgé après soumission confirmée).
- `useWorkspaceUiStore` : État du menu latéral, format de cotes affiché (`DECIMAL`, `FRACTIONAL`, `AMERICAN`), densité des tableaux (`compact` / `comfortable`).
- `useComparisonStore` : Identifiants UUID des stratégies ou runs sélectionnés pour comparaison côte à côte.

---

## 4. Système de Design Dark Premium (Tokens)

### 4.1 Palette Sémantique

| Rôle Visuel | Token CSS / Tailwind | Valeur Dark Mode | Usage |
|---|---|---|---|
| Fond principal | `--bg-canvas` | `#0B0F17` | Arrière-plan global de l'application |
| Surface primaire | `--bg-surface` | `#121826` | Cartes KPI, panneaux, tableaux |
| Surface élevée | `--bg-elevated` | `#1A2234` | Modales, popovers, bet slip flottant |
| Bordure subtile | `--border-subtle` | `#232D42` | Séparateurs de grilles et cartes |
| Texte principal | `--text-primary` | `#F1F5F9` | Titres, valeurs KPI |
| Texte secondaire | `--text-secondary` | `#94A3B8` | Libellés, métadonnées, horodatages |
| Accent marque | `--accent-primary` | `#3B82F6` | Actions principales, courbes actives |
| Profit / Succès / Won | `--semantic-profit` | `#10B981` | ROI positif, tickets gagnés, statut sain |
| Perte / Drawdown / Lost | `--semantic-loss` | `#EF4444` | Drawdown, tickets perdus, alertes critiques |
| Avertissement / Pending | `--semantic-warning` | `#F59E0B` | Tickets en attente, quota > 80 %, données synthétiques |
| Neutre / Void / Push | `--semantic-neutral` | `#64748B` | Paris annulés (`VOID`/`PUSH`) |

### 4.2 Typographie & Données Financières
- **Interface** : `Inter` (système de titres et textes UI).
- **Données quantitatives** : `JetBrains Mono` ou `font-variant-numeric: tabular-nums` obligatoire sur toutes les cotes, montants virtuels, pourcentages (ROI, Yield, Winrate) et colonnes de tableaux pour garantir un alignement vertical parfait.
- **Indicateur d'origine des données** : Un badge discret mais explicite (`Synthetic Dev Data` en ambre) est affiché sur tout écran contenant des objets dont `data_origin === 'synthetic_dev'`.

---

## 5. Module d'Administration Séparé (`features/admin/`)

Le back-office SaaS est isolé dans un sous-arbre de routes (`/admin/*`) chargé dynamiquement via `React.lazy()` afin de ne jamais alourdir le bundle utilisateur standard :

- **Garde de route RBAC (`RequireRoleGuard`)** : Vérifie la présence d'un rôle `ADMIN`, `SUPER_ADMIN` ou `SUPPORT` (le backend ré-applique systématiquement les mêmes Policies sur `/api/v1/admin/*`).
- **Sous-modules Admin** :
  - Supervision des utilisateurs, rôles et abonnements.
  - Gestion des plans SaaS, `plan_features` et coupons.
  - Monitoring des fournisseurs Sports/Odds (`data_provider_sync_logs`) et déclenchement manuel de resynchronisation.
  - Journal d'audit (`audit_logs`) avec filtres par acteur, entité et plage temporelle.
  - Paramètres système (`system_settings`) et gestion des contenus pédagogiques (`content_pages`).

---

## 6. Internationalisation (i18n), Formulaires et Responsive

### 6.1 Internationalisation (`i18next`)
- Langues supportées au lancement : `fr` (Français) et `en` (Anglais), architecture prête pour `es`, `de`, `pt`.
- Découpage par *namespaces* chargés à la demande (`common`, `sports`, `simulation`, `backtesting`, `billing`, `admin`).
- Formatage localisé des dates (UTC → fuseau utilisateur via `Intl.DateTimeFormat`) et des nombres décimaux.

### 6.2 Formulaires (`React Hook Form` + `Zod`)
- Chaque formulaire définit un schéma Zod strict (ex. `createStrategySchema`, `createTicketSchema`) synchronisé avec les règles backend.
- Les erreurs `422 Unprocessable Entity` renvoyées par Laravel sont mappées automatiquement sur les champs RHF correspondants (`setError`).

### 6.3 Stratégie Responsive

| Breakpoint | Largeur | Adaptation d'Interface |
|---|---|---|
| Mobile Web | `< 768px` | Navigation tiroir, bet slip en bottom sheet, tableaux transformés en cartes empilées. |
| Tablette | `768px – 1279px` | Barre latérale repliable (icônes), grilles KPI 2 colonnes, graphiques Recharts pleine largeur. |
| Desktop Quantitatif | `>= 1280px` | Layout 3 zones (sidebar navigation + espace analytique principal + tiroir bet slip ou inspecteur de stratégie), grilles KPI 4–6 colonnes. |

---

## 7. Sécurité Web & Performance

- **Authentification Sanctum SPA** : Cookie de session `HttpOnly` + `Secure` + `SameSite=Lax` + jeton CSRF via `GET /sanctum/csrf-cookie`. Aucun jeton d'authentification stocké dans `localStorage`.
- **Code Splitting** : Découpage par route (`React.lazy`) pour le constructeur de stratégies, le module de backtesting (Recharts) et le module Admin.
- **Virtualisation** : Les listes longues (`backtest_bets` pouvant contenir plusieurs milliers de lignes) utilisent la pagination serveur et/ou la virtualisation de lignes pour maintenir 60 FPS.
- **Contrôle des quotas UI (`useEntitlements`)** : Les fonctionnalités réservées aux plans supérieurs affichent un état clair d'upgrade sans jamais bloquer la vérification autoritaire côté backend.
