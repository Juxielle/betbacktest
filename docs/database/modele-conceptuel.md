# Modèle Conceptuel de Données (MCD) — BETLAB

> **SGBD Cible** : MySQL 8.0 (InnoDB, `utf8mb4_unicode_ci`)  
> **Couverture** : 62 entités réparties sur les 11 domaines du monolithe modulaire BETLAB  
> **Règle fondamentale** : Modèle strictement dédié à la simulation virtuelle et à l'analyse quantitative (zéro argent réel).

---

## 1. Principes de Modélisation Conceptuelle

1. **Séparation des responsabilités par grappes de domaines** : Le schéma est découpé en 6 clusters conceptuels cohérents alignés sur les 11 domaines applicatifs.
2. **Relations classiques explicites** : Les relations polymorphiques génériques sont évitées au profit de clés étrangères explicites (`FK`) garantissant l'intégrité référentielle native au niveau MySQL (à l'exception de la table Laravel `personal_access_tokens` ou des champs d'audit `auditable_type`/`auditable_id` purement journalisés).
3. **Immutabilité comptable et reproductibilité** :
   - Les mouvements de bankroll (`portfolio_transactions`) forment un **journal (ledger) en ajout seul** (*append-only*).
   - Les règlements de tickets (`ticket_settlements`) et exécutions de backtests (`strategy_runs` + `backtest_results` + `backtest_bets`) conservent des instantanés immuables garantissant la reproductibilité historique.
4. **Traçabilité de l'origine des données** : Toutes les entités sportives et de cotes portent un attribut `data_origin` (`live_provider`, `verified_historical`, `synthetic_dev`, `manual_admin`).

---

## 2. Cluster 1 : Identité, RBAC & Abonnements SaaS (`Identity` + `Subscription`)

### Entités et Invariants Métier
- Un **Utilisateur (`users`)** possède exactement un **Profil (`user_profiles`)** et un jeu de **Préférences (`user_preferences`)**, zéro ou plusieurs **Appareils (`user_devices`)**, et un ou plusieurs **Rôles RBAC (`roles`)** via `user_roles`.
- **Invariant RBAC vs Abonnement** : Les rôles (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`) sont totalement indépendants des plans commerciaux (`FREE`, `PRO`, `ELITE`, `ENTERPRISE`).
- Un utilisateur ne peut avoir qu'**un seul abonnement actif** (`status IN ('ACTIVE', 'TRIALING', 'PAST_DUE')`) simultanément.
- Les paiements enregistrés (`subscription_transactions`, `invoices`, `payment_webhooks`) concernent **exclusivement** la facturation de l'abonnement logiciel SaaS.

```mermaid
erDiagram
    USERS ||--|| USER_PROFILES : "possede"
    USERS ||--|| USER_PREFERENCES : "configure"
    USERS ||--o{ USER_DEVICES : "enregistre"
    USERS ||--o{ PERSONAL_ACCESS_TOKENS : "detient"
    USERS ||--o{ USER_ROLES : "est assigne"
    ROLES ||--o{ USER_ROLES : "attribue"
    ROLES ||--o{ ROLE_PERMISSIONS : "accorde"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "definit"

    PLANS ||--o{ PLAN_FEATURES : "contient"
    PLANS ||--o{ SUBSCRIPTIONS : "instancie"
    USERS ||--o{ SUBSCRIPTIONS : "souscrit"
    PAYMENT_PROVIDERS ||--o{ SUBSCRIPTIONS : "gere"
    SUBSCRIPTIONS ||--o{ SUBSCRIPTION_TRANSACTIONS : "genere"
    SUBSCRIPTIONS ||--o{ INVOICES : "facture"
    SUBSCRIPTION_TRANSACTIONS ||--o| INVOICES : "regle"
    COUPONS ||--o{ COUPON_REDEMPTIONS : "est utilise"
    USERS ||--o{ COUPON_REDEMPTIONS : "applique"
    SUBSCRIPTIONS ||--o{ COUPON_REDEMPTIONS : "beneficie"
    PAYMENT_PROVIDERS ||--o{ PAYMENT_WEBHOOKS : "emet"
```

---

## 3. Cluster 2 : Référentiel Sportif & Cotes Historiques (`Sports` + `Odds`)

### Entités et Invariants Métier
- Hiérarchie sportive stricte : `sports` → `competitions` (rattachée à un `country` optionnel pour les coupes internationales) → `seasons` → `matches`.
- Chaque **Match (`matches`)** oppose une **Équipe Domicile (`home_team_id`)** et une **Équipe Extérieure (`away_team_id`)** distinctes (`home_team_id <> away_team_id`), dans un **Stade (`stadium_id`)** optionnel.
- Les **Statistiques de match (`match_statistics`)** et les **Classements (`team_season_standings`)** portent des horodatages permettant le filtrage *Point-in-Time* du moteur de backtesting.
- Les **Cotes (`odds_snapshots`)** sont des séries temporelles immuables rattachées à `(match_id, bookmaker_id, odds_provider_id, market_id, market_selection_id, collected_at)`. Aucune cote historique n'est écrasée : chaque collecte ajoute un snapshot daté en UTC.

```mermaid
erDiagram
    SPORTS ||--o{ COMPETITIONS : "regroupe"
    COUNTRIES ||--o{ COMPETITIONS : "localise"
    COUNTRIES ||--o{ TEAMS : "represente"
    COUNTRIES ||--o{ STADIUMS : "situe"
    COUNTRIES ||--o{ PLAYERS : "nationalite"
    SPORTS ||--o{ TEAMS : "pratique"
    SPORTS ||--o{ MARKETS : "propose"
    COMPETITIONS ||--o{ SEASONS : "decoupe"
    SEASONS ||--o{ MATCHES : "planifie"
    STADIUMS ||--o{ MATCHES : "accueille"
    TEAMS ||--o{ MATCHES : "joue domicile ou exterieur"
    TEAMS ||--o{ PLAYERS : "emploie"
    MATCHES ||--o{ MATCH_STATISTICS : "mesure"
    TEAMS ||--o{ MATCH_STATISTICS : "realise"
    SEASONS ||--o{ TEAM_SEASON_STANDINGS : "classe"
    TEAMS ||--o{ TEAM_SEASON_STANDINGS : "figure"

    MARKETS ||--o{ MARKET_SELECTIONS : "offre"
    MATCHES ||--o{ ODDS_SNAPSHOTS : "cote"
    BOOKMAKERS ||--o{ ODDS_SNAPSHOTS : "publie"
    ODDS_PROVIDERS ||--o{ ODDS_SNAPSHOTS : "collecte"
    MARKETS ||--o{ ODDS_SNAPSHOTS : "type"
    MARKET_SELECTIONS ||--o{ ODDS_SNAPSHOTS : "issue"
```

*(Note : `data_provider_sync_logs` journalise chaque exécution d'ingestion provenant d'un fournisseur externe Sports ou Odds.)*

---

## 4. Cluster 3 : Bankroll Virtuelle & Simulation (`Bankroll` + `Simulation`)

### Entités et Invariants Métier
- Un utilisateur peut créer plusieurs **Portefeuilles virtuels (`portfolios`)** (dans la limite de son plan SaaS), chacun ayant sa devise virtuelle (`VCRED`, `VEUR`, `VUSD`), sa bankroll initiale (`initial_balance`) et son solde courant (`current_balance`).
- **Invariant de solde** : Pour tout portefeuille $p$, `p.current_balance` est toujours strictement égal au `balance_after` de sa dernière `portfolio_transactions`, et ne peut jamais être négatif (`current_balance >= 0.00`).
- Un **Ticket virtuel (`betting_tickets`)** appartient à un portefeuille et contient 1 sélection (`SIMPLE`) ou $N \ge 2$ sélections (`COMBINED`, `SYSTEM`) dans `ticket_selections`.
- Les **Paris virtuels unitaires (`virtual_bets`)** matérialisent les combinaisons individuelles issues d'un ticket (1 pour un `SIMPLE` ou `COMBINED`, $C(n,k)$ lignes pour un `SYSTEM`), simplifiant l'analyse unitaire et le règlement.
- Chaque règlement génère une entrée immuable dans `ticket_settlements` et, en cas de gain ou remboursement (`VOID`), une transaction créditrice dans `portfolio_transactions`.

```mermaid
erDiagram
    USERS ||--o{ PORTFOLIOS : "detient"
    PORTFOLIOS ||--o{ PORTFOLIO_TRANSACTIONS : "enregistre ledger"
    PORTFOLIOS ||--o{ BETTING_TICKETS : "finance virtuellement"
    USERS ||--o{ BETTING_TICKETS : "place"
    BETTING_TICKETS ||--o{ TICKET_SELECTIONS : "compose"
    BETTING_TICKETS ||--o{ VIRTUAL_BETS : "decompose"
    BETTING_TICKETS ||--o| TICKET_SETTLEMENTS : "est regle par"
    BETTING_TICKETS ||--o{ PORTFOLIO_TRANSACTIONS : "declenche"

    MATCHES ||--o{ TICKET_SELECTIONS : "concerne"
    MARKETS ||--o{ TICKET_SELECTIONS : "vise"
    MARKET_SELECTIONS ||--o{ TICKET_SELECTIONS : "choisit"
    ODDS_SNAPSHOTS ||--o{ TICKET_SELECTIONS : "reference cote"
```

---

## 5. Cluster 4 : Stratégies Quantitatives & Backtesting (`Strategy` + `Backtesting`)

### Entités et Invariants Métier
- Une **Stratégie (`strategies`)** définit un périmètre (sport, compétitions, type de mise `FLAT`/`PERCENTAGE`/`KELLY_FRACTIONAL`, plafond de mise) et un arbre logique de filtrage :
  - Des **Groupes de conditions (`strategy_condition_groups`)** combinés par opérateur logique (`AND` / `OR`, supportant un parent optionnel pour l'imbrication).
  - Des **Conditions atomiques (`strategy_conditions`)** typées (ex. `ODDS_BETWEEN`, `HOME_WIN_RATE_LAST_5`, `TEAM_RANK_DIFF`, `GOALS_AVG_OVER`).
- Chaque exécution crée un **Run (`strategy_runs`)** qui fige l'état de la stratégie (`strategy_snapshot_json`), produit un résumé agrégé unique dans **`backtest_results`** (ROI, Yield, Max Drawdown, Sharpe, Profit Factor, Expectancy, courbe d'équité, Walk-Forward) et le détail pari par pari dans **`backtest_bets`**.
- Les utilisateurs peuvent comparer plusieurs stratégies/runs via **`strategy_comparisons`** et **`strategy_comparison_items`**.

```mermaid
erDiagram
    USERS ||--o{ STRATEGIES : "concoit"
    SPORTS ||--o{ STRATEGIES : "cible"
    STRATEGIES ||--o{ STRATEGY_CONDITION_GROUPS : "structure"
    STRATEGY_CONDITION_GROUPS ||--o{ STRATEGY_CONDITIONS : "contient"
    STRATEGIES ||--o{ STRATEGY_RUNS : "execute"
    USERS ||--o{ STRATEGY_RUNS : "lance"
    STRATEGY_RUNS ||--o| BACKTEST_RESULTS : "synthetise"
    STRATEGY_RUNS ||--o{ BACKTEST_BETS : "simule"
    MATCHES ||--o{ BACKTEST_BETS : "evalue"
    MARKETS ||--o{ BACKTEST_BETS : "selectionne"
    MARKET_SELECTIONS ||--o{ BACKTEST_BETS : "parie sur"

    USERS ||--o{ STRATEGY_COMPARISONS : "cree"
    STRATEGY_COMPARISONS ||--o{ STRATEGY_COMPARISON_ITEMS : "inclut"
    STRATEGIES ||--o{ STRATEGY_COMPARISON_ITEMS : "compare"
    STRATEGY_RUNS ||--o{ STRATEGY_COMPARISON_ITEMS : "reference run"
```

---

## 6. Cluster 5 : Gamification, Synchronisation & Administration (`Gamification` + `Synchronization` + `Administration`)

### Entités et Invariants Métier
- **Gamification** : Les `challenges` évaluent les performances virtuelles d'un `portfolio` sur une période bornée (`challenge_entries`). Les `badges` sont attribués une seule fois par utilisateur (`user_badges`). Les `learning_objectives` guident l'apprentissage de la gestion de bankroll et de l'analyse quantitative (`user_learning_progress`).
- **Synchronisation** : Chaque appareil mobile déclaré dans `user_devices` dispose d'un état de synchronisation dans `sync_devices` (dernier curseur, version schéma). Chaque mutation reçue passe par `sync_operations` (garantie d'idempotence) et chaque batch est audité dans `sync_logs`.
- **Administration** : `audit_logs` trace toutes les actions sensibles ; `system_settings` stocke les paramètres globaux administrables ; `notifications` gère les alertes in-app/push ; `user_activities` conserve le fil d'activité produit ; `content_pages` héberge les pages pédagogiques et légales multilingues.

```mermaid
erDiagram
    CHALLENGES ||--o{ CHALLENGE_ENTRIES : "inscrit"
    USERS ||--o{ CHALLENGE_ENTRIES : "participe"
    PORTFOLIOS ||--o{ CHALLENGE_ENTRIES : "engage"
    BADGES ||--o{ USER_BADGES : "recompense"
    USERS ||--o{ USER_BADGES : "obtient"
    LEARNING_OBJECTIVES ||--o{ USER_LEARNING_PROGRESS : "suit"
    USERS ||--o{ USER_LEARNING_PROGRESS : "progresse"

    USERS ||--o{ SYNC_DEVICES : "synchronise"
    USER_DEVICES ||--o| SYNC_DEVICES : "etend"
    SYNC_DEVICES ||--o{ SYNC_OPERATIONS : "transmet"
    USERS ||--o{ SYNC_OPERATIONS : "initie"
    SYNC_DEVICES ||--o{ SYNC_LOGS : "journalise"

    USERS ||--o{ AUDIT_LOGS : "est acteur"
    USERS ||--o{ NOTIFICATIONS : "recoit"
    USERS ||--o{ USER_ACTIVITIES : "effectue"
```

---

## 7. Récapitulatif Global des Cardinalités et Invariants Critiques

| Invariant | Tables Concernées | Mécanisme de Garantie |
|---|---|---|
| Unicité de la clé métier externe | Toutes les entités publiques/syncables | `UNIQUE (uuid)` en `CHAR(36)` |
| Intégrité du solde virtuel | `portfolios`, `portfolio_transactions` | Transaction ACID + `SELECT ... FOR UPDATE` + `CHECK (current_balance >= 0)` |
| Zéro duplication offline | `sync_operations`, `betting_tickets` | `UNIQUE (user_id, idempotency_key)` et `UNIQUE (uuid)` |
| Interdiction d'auto-opposition d'équipe | `matches` | `CHECK (home_team_id <> away_team_id)` |
| Règlement unique par ticket | `ticket_settlements` | `UNIQUE (betting_ticket_id)` |
| Cohérence Point-in-Time | `odds_snapshots`, `backtest_bets` | Index composite sur `collected_at` et filtrage strict `<= kickoff_at` |
| Zéro mélange Prod / Données Synthétiques | `matches`, `odds_snapshots`, `teams`, etc. | Colonne explicite `data_origin` sur les données sportives et de cotes |
