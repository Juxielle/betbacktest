# Décisions d'Architecture (ADR) — BETLAB

> Ce document consigne les décisions architecturales structurantes du projet BETLAB au format **Architecture Decision Record (ADR)**. Chaque décision indique son contexte, l'option retenue, les alternatives écartées et ses conséquences techniques.

---

## Index des ADR

| ID | Titre | Statut |
|---|---|---|
| **ADR-001** | Monolithe Modulaire Laravel 12 plutôt que Microservices | Acceptée |
| **ADR-002** | Séparation stricte entre RBAC (Rôles) et Abonnement SaaS (Quotas/Plans) | Acceptée |
| **ADR-003** | Précision arithmétique stricte (`DECIMAL` + `bcmath`) vs `FLOAT` | Acceptée |
| **ADR-004** | Authentification duale Sanctum (Cookies SPA Web + Device Bearer Token Mobile) | Acceptée |
| **ADR-005** | Autorité absolue de l'horloge serveur pour le Pre-Match Cutoff Offline | Acceptée |
| **ADR-006** | Moteur de Backtesting Point-in-Time (Zéro Look-Ahead Bias) asynchrone | Acceptée |
| **ADR-007** | Définitions mathématiques canoniques du Yield, du ROI et du Max Drawdown | Acceptée |
| **ADR-008** | Traçabilité obligatoire `data_origin` et séparation Seeders Prod vs Dev | Acceptée |
| **ADR-009** | Stratégie Offline-First Mobile : Drift SQLite + Push/Pull Idempotent | Acceptée |
| **ADR-010** | Partitionnement et indexation composite de `odds_snapshots` et `backtest_bets` | Acceptée |
| **ADR-011** | Modèle strictement virtuel (Zéro argent réel) et isolation de la facturation SaaS | Acceptée |
| **ADR-012** | Clés primaires hybrides (`BIGINT UNSIGNED` interne + `CHAR(36)` UUID externe) | Acceptée |

---

## ADR-001 : Monolithe Modulaire Laravel 12 plutôt que Microservices

- **Contexte** : BETLAB couvre 11 domaines métier (Identity, Subscription, Sports, Odds, Bankroll, Simulation, Strategy, Backtesting, Gamification, Synchronization, Administration) avec de fortes contraintes de cohérence transactionnelle (ex. placement de ticket + débit portefeuille + vérification quota + journalisation sync).
- **Décision** : Adopter un **Monolithe Modulaire** dans Laravel 12 (`app/Domains/<Domain>/`) avec des frontières de domaines strictes, communication par Contracts/DTOs et Domain Events, et isolation des charges lourdes via des pools de workers Redis séparés (`backtesting`, `settlement`, `sync`).
- **Alternatives écartées** : Microservices dès la V1 (surcoût DevOps majeur, transactions distribuées complexes, latence inter-services, complexité de déploiement).
- **Conséquences** : Transactions ACID natives MySQL sur les flux financiers virtuels ; vélocité de développement élevée ; possibilité future d'extraire uniquement le worker `Backtesting` en phase 3 sans refonte globale.

---

## ADR-002 : Séparation stricte entre RBAC (Rôles) et Abonnement SaaS (Quotas/Plans)

- **Contexte** : Une erreur fréquente dans les SaaS consiste à créer des rôles `PRO_USER` ou `ELITE_USER`, mélangeant sécurité système et droits commerciaux.
- **Décision** : Maintenir deux axes orthogonaux :
  - **RBAC (`Identity`)** : `roles` (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`) et `permissions` contrôlent les privilèges opérationnels et d'administration.
  - **Entitlements (`Subscription`)** : `plans` (`FREE`, `PRO`, `ELITE`, `ENTERPRISE`), `plan_features` et `subscriptions` contrôlent les quotas (nombre de portefeuilles, stratégies, backtests/mois, profondeur historique, Walk-Forward, export).
- **Conséquences** : Un administrateur peut tester le plan `FREE` sans perdre ses droits admin ; un changement de tarif ou un coupon ne touche jamais aux tables de sécurité RBAC.

---

## ADR-003 : Précision arithmétique stricte (`DECIMAL` + `bcmath`) vs `FLOAT`

- **Contexte** : Les calculs cumulés sur des milliers de paris virtuels ou de lignes de backtest subissent des erreurs d'arrondi binaires cumulatives en IEEE 754 (`0.1 + 0.2 !== 0.3`), provoquant des écarts de solde dans le ledger.
- **Décision** : Utiliser exclusivement `DECIMAL(15,2)` pour les montants virtuels, `DECIMAL(10,4)` pour les cotes et métriques/pourcentages en MySQL ; manipuler ces valeurs en `string` + `bcmath` (`DecimalMath`) en PHP et en `TEXT`/`String` dans Drift SQLite et les DTOs JSON.
- **Conséquences** : Zéro dérive comptable entre le solde de `portfolios` et la somme de `portfolio_transactions` ; auditabilité financière exacte.

---

## ADR-004 : Authentification duale Sanctum (Cookies SPA Web + Device Bearer Token Mobile)

- **Contexte** : Le client Web tourne dans un navigateur (sensible aux attaques XSS sur `localStorage`), tandis que l'application mobile Flutter fonctionne nativement et doit persister une session hors ligne par appareil.
- **Décision** : Utiliser **Laravel Sanctum** dans ses deux modes natifs :
  - **Web SPA** : Cookies de session `HttpOnly`, `Secure`, `SameSite=Lax` + protection CSRF (`/sanctum/csrf-cookie`).
  - **Mobile Flutter** : Personal Access Tokens scopés, liés à `user_devices` / `sync_devices`, stockés dans `flutter_secure_storage` (Keystore/Keychain) et révocables appareil par appareil.
- **Conséquences** : Sécurité optimale sur chaque plateforme sans maintenir deux systèmes d'authentification distincts.

---

## ADR-005 : Autorité absolue de l'horloge serveur pour le Pre-Match Cutoff Offline

- **Contexte** : En mode Offline-First, un utilisateur mobile peut tenter de falsifier l'horloge système de son appareil ou de placer un pari hors ligne alors qu'un match a déjà commencé.
- **Décision** : L'horodatage client `client_created_at` est purement informatif. Un ticket pré-match synchronisé n'est accepté que si `server_received_at < match.kickoff_at` (moins la marge configurable `prematch_cutoff_seconds`) pour **toutes** ses sélections. En cas de dépassement, le ticket est enregistré avec le statut `REJECTED`/`EXPIRED` et le code `KICKOFF_PASSED_BEFORE_SYNC`, sans débit de bankroll.
- **Conséquences** : Intégrité totale des simulations, classements et challenges ; transparence complète envers l'utilisateur (aucune suppression silencieuse).

---

## ADR-006 : Moteur de Backtesting Point-in-Time (Zéro Look-Ahead Bias) asynchrone

- **Contexte** : Un backtest quantitatif qui utiliserait des statistiques de fin de saison ou des cotes post-match produirait des résultats biaisés et scientifiquement invalides. De plus, évaluer plusieurs saisons peut prendre plusieurs secondes à minutes.
- **Décision** : Exécuter les backtests de façon asynchrone via la file Redis dédiée `backtesting` en imposant une contrainte **Point-in-Time** stricte : à l'évaluation d'un match à `kickoff_at`, seules les données antérieures (`finished_at < kickoff_at`, `odds_snapshots.collected_at <= kickoff_at`) sont accessibles, et la définition de la stratégie est figée dans `strategy_runs.strategy_snapshot_json`.
- **Conséquences** : Reproductibilité exacte d'un run même si la stratégie est modifiée par la suite ; aucune dégradation de latence de l'API HTTP.

---

## ADR-007 : Définitions mathématiques canoniques du Yield, du ROI et du Max Drawdown

- **Contexte** : Dans l'écosystème des paris sportifs, les termes *ROI* et *Yield* sont souvent confondus entre eux, générant des incohérences entre écrans Web, Mobile et rapports.
- **Décision** : Adopter et documenter les formules canoniques suivantes dans l'ensemble de BETLAB :
  - **Profit Net** : $\text{NetProfit} = \sum \text{payout} - \sum \text{stake}$ (les paris `VOID`/`PUSH` ont $\text{payout} = \text{stake}$, donc profit nul).
  - **Yield (%)** (rendement sur mises engagées) : $\text{Yield} = \frac{\text{NetProfit}}{\sum \text{stake}_{\text{settled}}} \times 100$ (hors mises remboursées `VOID`, ou explicitement documenté dans le filtre).
  - **ROI (%)** (rendement sur bankroll initiale) : $\text{ROI} = \frac{\text{NetProfit}}{\text{InitialBankroll}} \times 100$.
  - **Max Drawdown (%)** : $\max_{t} \left( \frac{\text{PeakEquity}_t - \text{Equity}_t}{\text{PeakEquity}_t} \right) \times 100$, où $\text{PeakEquity}_t = \max_{s \le t} \text{Equity}_s$.
- **Conséquences** : Cohérence mathématique absolue entre les dashboards `Bankroll`, `Simulation` et `Backtesting`.

---

## ADR-008 : Traçabilité obligatoire `data_origin` et séparation Seeders Prod vs Dev

- **Contexte** : Durant le développement et les démonstrations, des données synthétiques sont nécessaires, mais elles ne doivent jamais polluer un environnement de production ni être présentées comme des cotes réelles.
- **Décision** : Ajouter une colonne `data_origin` (`live_provider`, `verified_historical`, `synthetic_dev`, `manual_admin`) sur les tables de données sportives et de cotes, et séparer strictement `CoreSeeder` (idempotent, sûr en prod : rôles, permissions, plans, sports de base, marchés) de `SyntheticDevSeeder` (bloqué par garde d'environnement `if (app()->isProduction()) throw ...`).
- **Conséquences** : Conformité éthique et transparence totale ; affichage automatique d'un badge d'avertissement dans les UIs en présence de données `synthetic_dev`.

---

## ADR-009 : Stratégie Offline-First Mobile : Drift SQLite + Push/Pull Idempotent

- **Contexte** : L'application Flutter doit fonctionner dans les transports ou zones à faible réseau sans perdre les actions de l'utilisateur ni créer de doublons lors des reconnexions instables.
- **Décision** : Utiliser **Drift (SQLite)** comme cache local réactif + `local_sync_queue` avec UUID v4 générés côté client (`client_uuid` + `idempotency_key`), synchronisés via `POST /api/v1/sync` et `GET /api/v1/sync/pull?cursor=...` sous orchestration `Workmanager` + `connectivity_plus`. En V1, les backtests restent exécutés exclusivement sur le serveur et leurs résultats sont mis en cache localement en lecture seule.
- **Conséquences** : Résilience réseau forte, zéro duplication de tickets, empreinte disque mobile maîtrisée (< 35 Mo).

---

## ADR-010 : Partitionnement et indexation composite de `odds_snapshots` et `backtest_bets`

- **Contexte** : `odds_snapshots` (plusieurs millions de lignes par saison) et `backtest_bets` (potentiellement des dizaines de millions de lignes sur l'ensemble des utilisateurs) sont les deux tables à plus forte croissance de la plateforme.
- **Décision** :
  - `odds_snapshots` : Index composite couvrant `(match_id, market_id, market_selection_id, collected_at DESC)` et partitionnement mensuel par `RANGE COLUMNS(collected_at)` (incluant `collected_at` dans la clé primaire composite si partitionné).
  - `backtest_bets` : Index composite `(strategy_run_id, placed_at, id)` pour le rendu chronologique et la pagination rapide, et partitionnement par `HASH(strategy_run_id)` ou purge/archivage selon la rétention du plan.
- **Conséquences** : Requêtes point-in-time rapides (< 10 ms) et opérations de purge/archivage sans verrouillage massif de table.

---

## ADR-011 : Modèle strictement virtuel (Zéro argent réel) et isolation de la facturation SaaS

- **Contexte** : Le statut juridique et l'éthique produit de BETLAB reposent sur son positionnement de plateforme d'analyse quantitative et d'entraînement 100 % virtuel.
- **Décision** : Interdire structurellement toute table, route ou fonctionnalité de dépôt, retrait, KYC de jeu d'argent, transfert entre utilisateurs ou paiement de gains. Les tables `subscriptions`, `invoices`, `subscription_transactions` et `payment_webhooks` concernent exclusivement la facturation de l'abonnement logiciel SaaS via un prestataire certifié externe.
- **Conséquences** : Périmètre produit limpide, conformité internationale simplifiée, protection des utilisateurs.

---

## ADR-012 : Clés primaires hybrides (`BIGINT UNSIGNED` interne + `CHAR(36)` UUID externe)

- **Contexte** : L'exposition d'IDs auto-incrémentés dans les URLs REST permet l'énumération des ressources (IDOR/scraping) et complique la création d'entités hors ligne sur mobile. À l'inverse, utiliser un `CHAR(36)` comme clé primaire clusterisée InnoDB dégrade la compacité des index secondaires et les jointures volumineuses.
- **Décision** : Utiliser `BIGINT UNSIGNED AUTO_INCREMENT` comme clé primaire interne (`id`) et clé étrangère pour toutes les jointures MySQL, couplée à une colonne `uuid CHAR(36) NOT NULL UNIQUE` sur toutes les entités exposées publiquement par l'API ou créables hors ligne.
- **Conséquences** : Performances InnoDB optimales sur les jointures massives (`odds_snapshots`, `backtest_bets`), sécurité anti-énumération sur l'API `/api/v1/*` et compatibilité native avec les `client_uuid` générés par Flutter.
