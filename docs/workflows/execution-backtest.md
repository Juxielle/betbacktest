# Workflow — Exécution Chronologique d'un Backtest Quantitatif (12 Étapes & Anti-Biais)

> **Identifiant** : `WF-006` | **Domaine** : Strategies & Backtesting  
> **Objectif** : Exécuter de manière asynchrone, déterministe et sans biais de regard vers le futur (*zero look-ahead bias*) une stratégie sur l'historique sportif, en respectant les quotas du plan, la validation Train/Validation et Walk-Forward, le calcul exact en BCMath (`DECIMAL`) et la persistance complète du rapport.

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteurs** | Utilisateur authentifié (`user`, e-mail vérifié), API Laravel, Middlewares `EnsurePlanFeature` / `EnsurePlanQuota`, Worker Redis Horizon (`RunBacktestJob`), Base de données, Service Notifications |
| **Préconditions** | `Idempotency-Key` fourni ; `strategy_id` appartenant à l'utilisateur ; quota `max_backtests_per_month` et `max_concurrent_backtests` respectés ; profondeur `[date_from, date_to]` ≤ `historical_depth_years` du plan ; si `validation_mode = walk_forward`, `walk_forward_enabled = true`. |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    actor User as Utilisateur (Web / Flutter)
    participant API as API Laravel (/api/v1/backtests)
    participant Guard as Quota & Feature Guards
    participant DB as Base de donnees
    participant Worker as Redis Worker (RunBacktestJob)
    participant Notif as Service Notifications

    User->>API: POST /api/v1/backtests (strategy_id, initial_capital, date_from, date_to, validation_mode) [Idempotency-Key]
    API->>Guard: Verification Policy + Quotas mensuel/concurrent + Profondeur historique + Feature Walk-Forward
    Guard-->>API: Autorise
    API->>DB: INSERT backtests (status="queued", strategy_version_id, progress_percent=0)
    API->>Worker: Dispatch RunBacktestJob(backtest_id) sur file "backtests"
    API-->>User: 202 Accepted { data: { id, status: "queued", progress_percent: 0 } }

    Note over Worker,DB: Pipeline chronologique strict en 12 etapes
    Worker->>DB: UPDATE backtests SET status="running", started_at=NOW()
    Worker->>DB: Chargement univers matchs termines ordonnes par kickoff_at ASC + data_origin autorise
    loop Par fenetre (Simple / Train-Val / Walk-Forward) et par match t chronologique
        Worker->>Worker: Verif signal annulation Redis (backtest:cancel:{id})
        Worker->>DB: Lecture stats STRICTEMENT point-in-time (computed_before kickoff_at)
        Worker->>DB: Lecture dernier odds_snapshot pre-match (captured_at < kickoff_at)
        Worker->>Worker: Evaluation arbre AND/OR + Staking BCMath + Slippage + Evaluation resultat 9 marches
        Worker->>Worker: Mise a jour equity curve + drawdown + progress_percent (chaque 5%)
    end
    Worker->>Worker: Calcul KPI agreges (ROI, Yield, Winrate, Max Drawdown, Sharpe, CLV, p-value / Monte Carlo)
    Worker->>DB: BEGIN TRANSACTION
    Worker->>DB: Bulk INSERT backtest_bets (lots de 500) + INSERT backtest_equity_points
    Worker->>DB: UPDATE backtests SET status="completed", progress_percent=100, summary_kpis, finished_at=NOW()
    Worker->>DB: COMMIT TRANSACTION
    Worker->>Notif: Notification in-app + Push "Backtest termine"

    User->>API: GET /api/v1/backtests/{id} & GET /api/v1/backtests/{id}/bets
    API-->>User: 200 OK (KPI complets, metriques Out-of-Sample, courbe et paris detailles)
```

---

## 3. Les 12 étapes chronologiques d'exécution (`RunBacktestJob`)

1. **Verrouillage de la version de stratégie** : Chargement immuable de `strategy_versions.definition_json` et vérification de son `definition_hash`.
2. **Initialisation du contexte d'exécution** : Passage à `status = running`, initialisation du capital virtuel `initial_capital` (`DECIMAL(15,2)`), du compteur de risque (stop-loss drawdown, plafond journalier) et des bornes temporelles UTC.
3. **Extraction stricte de l'univers historique** : Requête des matchs `status = finished` correspondant à `universe` (sports, compétitions), dans `[date_from, date_to]`, filtrés par `data_origin_policy` (`live_provider`, `verified_historical`, etc.), **triés impérativement par `kickoff_at ASC, id ASC`**. Contrôle d'échantillon minimal (`BACKTEST_INSUFFICIENT_HISTORICAL_DATA` si insuffisant).
4. **Découpage anti-biais (Validation Mode)** :
   - `standard` : exécution simple avec avertissement de risque de sur-apprentissage.
   - `train_validation` : séparation chronologique stricte (ex. 70 % In-Sample / 30 % Out-of-Sample, **jamais** de mélange aléatoire qui violerait la causalité temporelle).
   - `walk_forward` : génération de fenêtres glissantes `(Train_k, Test_k)` avec pas `step_months`, agrégation dédiée des performances **Out-of-Sample** afin de mesurer la robustesse réelle.
5. **Contrôle coopératif d'annulation** : À chaque bloc de 50 matchs, vérification du drapeau Redis `backtest:cancel:{id}` (posé par `POST /api/v1/backtests/{id}/cancel`).
6. **Chargement Point-in-Time des statistiques (Anti Look-Ahead Bias)** : Les statistiques d'équipe (forme 5 derniers matchs, moyenne de buts, xG, H2H) sont lues exclusivement depuis des indicateurs calculés **strictement avant `match.kickoff_at`**. Aucune donnée issue du match `t` ou d'un match `> t` n'est accessible.
7. **Récupération de la cote pré-match historique** : Sélection du dernier snapshot dans `odds_snapshots` tel que `captured_at < match.kickoff_at` (tolérance configurable, ex. dernière cote connue avant coup d'envoi) pour le marché cible ; application éventuelle du `slippage_bps` (ex. -50 bps pour simuler le frottement de marché). Si aucune cote pré-match valide n'existe -> match ignoré et comptabilisé dans `skipped_missing_odds`.
8. **Évaluation déclarative de l'arbre `AND`/`OR`** : Exécution déterministe de l'évaluateur AST sans code arbitraire. Si faux -> passage au match suivant.
9. **Calcul de la mise et contrôles de risque** : Calcul exact en **BCMath** selon `staking` (Flat, % Bankroll sur solde disponible à l'instant `t`, Fractional Kelly) ; application des plafonds `max_bets_per_day`, `min_stake` et `stop_loss_drawdown_percent`. Si solde insuffisant -> pari ignoré et comptabilisé dans `skipped_risk_limit`.
10. **Règlement chronologique déterministe** : Évaluation du résultat du pari via le même `MarketRuleEvaluator` (9 marchés canoniques) que la simulation live ; mise à jour de l'équité, du pic historique (`peak_equity`) et du drawdown courant.
11. **Mise à jour de progression et agrégation des KPI** : Publication de `progress_percent` (tous les 5 %), puis calcul final exact des KPI globaux et par segment (In-Sample vs Out-of-Sample) :
    - Total paris, Winrate %, Profit Net (`DECIMAL(15,2)`), **ROI %** (`net_profit / initial_capital * 100`), **Yield %** (`net_profit / total_staked * 100`), **Max Drawdown % & durée**, **Sharpe / Sortino ratio**, **Profit Factor**, **CLV moyen** (Closing Line Value si cote de clôture disponible), plus distribution **Monte Carlo** (si activé par le plan).
12. **Persistance atomique & Notification** : Insertion par lots (`backtest_bets`, `backtest_equity_points`), passage à `status = completed`, stockage de la répartition exacte par `data_origin` utilisée, et envoi d'une notification in-app / push.

---

## 4. Cas d'erreur et branches alternatives

| Scénario | Comportement |
| :--- | :--- |
| **Annulation par l'utilisateur en cours d'exécution** | `POST /api/v1/backtests/{id}/cancel` pose le drapeau Redis ; le worker s'arrête proprement, nettoie les données temporaires, passe le statut à `cancelled` et **ne recrédite pas** le quota déjà entamé si > 20 % exécuté (règle configurable). |
| **Timeout ou crash worker Horizon** | Le job dispose d'un `timeout = 300s` et `tries = 2` (idempotent : purge les résultats partiels avant reprise). Après échec définitif : `status = failed`, `error_code` tracé, quota mensuel restitué à l'utilisateur. |
| **Données synthétiques incluses dans le périmètre** | Si `synthetic_dev` a été sélectionné, un bandeau permanent `data_origin_warning` est attaché au rapport et aux exports PDF/CSV. |
| **Fenêtre Walk-Forward incohérente** | Rejet synchrone avant mise en file (`422 BACKTEST_INVALID_WALK_FORWARD_WINDOW`). |

---

## 5. Invariants

- **Déterminisme absolu** : Deux backtests lancés sur la même `strategy_version_id`, les mêmes dates, la même `data_origin_policy` et le même `initial_capital` produisent au centime près (`DECIMAL(15,2)`) les mêmes paris et les mêmes KPI.
- **Zéro look-ahead bias** : Aucune requête SQL du moteur ne lit de statistiques ou de cotes postérieures à `match.kickoff_at`.
