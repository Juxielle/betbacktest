# Moteur de Backtesting Quantitatif — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : `Backtesting`  
> **Règles liées** : `RG-036` à `RG-046`, `RG-047`, `RG-048`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Philosophie scientifique du backtesting

Un backtest mal conçu est plus dangereux qu'aucun backtest : il crée une illusion de rentabilité qui s'effondre dès la mise en pratique. Le moteur de BETLAB est donc conçu autour de quatre exigences de rigueur quantitative :

1. **Causalité temporelle stricte (Point-in-Time)** : À l'instant d'évaluer un match, le moteur ne voit strictement que ce qui était connu avant le coup d'envoi.
2. **Intégrité des cotes pré-match** : Seules des cotes historisées avant `kickoff_at` sont utilisées ; les manques de données sont mesurés et exposés, jamais masqués.
3. **Détection active des biais et du sur-ajustement (*overfitting*)** : Support natif du split *Train / Validation*, du *Walk-Forward* et d'alertes statistiques automatiques.
4. **Reproductibilité déterministe** : Deux exécutions sur le même snapshot de stratégie, les mêmes paramètres et le même univers de données produisent des résultats bit-à-bit identiques.

---

## 2. Architecture du moteur chronologique en 12 étapes

```mermaid
flowchart TD
    S1["1. Validation requête, droits plan & quota mensuel"] --> S2["2. Verrouillage snapshot stratégie & création backtest_run (queued)"]
    S2 --> S3["3. Dispatch asynchrone Laravel Queue + Redis (file selon priorité plan)"]
    S3 --> S4["4. Transition running & chargement univers matchs triés par (kickoff_at ASC, id ASC)"]
    S4 --> S5["5. Vérification data_origin & filtrage cotes pré-match (captured_at < kickoff_at)"]
    S5 --> S6["6. Reconstruction Point-in-Time des features (classements, forme, buts avant kickoff_at)"]
    S6 --> S7["7. Évaluation AST sécurisée des groupes AND/OR & conditions typées"]
    S7 --> S8["8. Calcul de mise (6 méthodes) sur capital virtuel courant & contrôle solde"]
    S8 --> S9["9. Règlement chronologique du pari via MarketRuleInterface & mise à jour equity curve"]
    S9 --> S10["10. Calcul des KPI globaux, splits (Train/Val ou Walk-Forward) & ventilations"]
    S10 --> S11["11. Génération diagnostics qualité (min_sample_size, missing_odds, overfitting)"]
    S11 --> S12["12. Persistance atomique résultats, statut completed & notification utilisateur"]
```

### Détail opérationnel des 12 étapes

| Étape | Opération | Garanties & garde-fous |
| :---: | :--- | :--- |
| **1** | **Validation des entrées & quotas** | Vérifie la période demandée (`<= backtest_history_months` du plan), le quota `max_monthly_backtests`, le droit `train_validation_split` ou `walk_forward_testing`, la validité du capital initial (`DECIMAL(15,2) > 0`). Consomme 1 unité de quota (remboursable en cas de `failed` technique). |
| **2** | **Snapshot immuable & enregistrement `queued`** | Verrouille la `StrategyVersion` et copie intégralement ses conditions, sa méthode de mise et les paramètres du run (`date_from`, `date_to`, `competition_ids`, `odds_selection_policy`, `split_config`) dans `backtest_runs`. |
| **3** | **Mise en file asynchrone (`RG-043`)** | Envoie `RunBacktestJob` dans Redis sur la file correspondant au plan (`backtests_priority`, `backtests_high`, `backtests_normal`, `backtests_low`). Retourne immédiatement `202 Accepted` avec l'UUID du run. |
| **4** | **Tri chronologique déterministe** | Le worker passe le statut à `running` et charge les matchs terminés (ou annulés pour tester la gestion `void`) dans l'intervalle `[date_from, date_to]`, triés strictement par `kickoff_at ASC, id ASC`. |
| **5** | **Résolution stricte des cotes pré-match (`RG-038`)** | Pour chaque match et le marché cible de la stratégie, sélectionne le snapshot pré-match selon la politique du run (par défaut : **dernier snapshot valide avant coup d'envoi**, `captured_at < kickoff_at`, ou fenêtre configurée ex. `H-24 à H-1`). Si aucun snapshot pré-match valide n'existe : le match n'est pas simulé et `missing_odds_count` est incrémenté. |
| **6** | **Reconstruction *Point-in-Time* (`RG-037`)** | Calcule ou lit l'état statistique des équipes **strictement avant `kickoff_at`** : uniquement les matchs avec `finished_at < match.kickoff_at`. Aucune table de classement « fin de saison » n'est jamais lue directement. |
| **7** | **Évaluation de l'AST de stratégie (`RG-036`)** | Évalue récursivement l'arbre `AND`/`OR` sur le `PointInTimeMatchContext` (max 3 niveaux). Si une métrique requise est indisponible (ex. journée 1 alors que la condition demande les 5 derniers matchs), la condition renvoie `false` et le match est compté dans `insufficient_history_count`. |
| **8** | **Calcul de la mise virtuelle** | Si la stratégie déclenche un signal, calcule la mise exacte (`bcmath`) selon `staking_method` sur le capital courant $E_{\text{courant}}$. Gestion de l'exposition simultanée : les matchs démarrant au même créneau horaire partagent le solde disponible avant leur règlement (pas de réutilisation magique d'un gain non encore terminé !). |
| **9** | **Règlement et mise à jour séquentielle** | Règle le pari à `finished_at` via `MarketRuleInterface` (`won`, `lost`, `void` → `refunded`), met à jour le capital virtuel, enregistre l'entrée dans `backtest_bets` et un point horodaté sur la courbe d'équité. Met à jour `progress_pct` périodiquement (tous les 5 %). |
| **10** | **Calcul des KPI et ventilations** | Exécute le `KpiCalculatorService` (formules exactes de `calcul-indicateurs.md`) sur l'ensemble global, puis par segment (*train*/*validation* ou fenêtres *walk-forward*) et par axes de ventilation (compétition, marché, tranches de cotes, mois/semaines). |
| **11** | **Diagnostics qualité & anti-biais** | Évalue les seuils : `LOW_SAMPLE_SIZE`, `HIGH_MISSING_ODDS_RATIO`, `OVERFITTING_RISK`, `SYNTHETIC_DATA_PRESENT`, `BANKRUPTCY_REACHED` (si solde virtuel tombe sous la mise minimale). |
| **12** | **Persistance finale & notification** | Enregistre le résumé KPI et les diagnostics, passe le statut à `completed`, émet `BacktestCompletedNotification` (In-App / Email / Push selon préférences). |

---

## 3. Garde-fous anti-biais détaillés

| Biais statistique | Définition du risque | Mécanisme de protection BETLAB |
| :--- | :--- | :--- |
| **Look-ahead bias (Biais d'anticipation)** | Utiliser des informations indisponibles avant le coup d'envoi (classement final, blessures annoncées après, buts du match lui-même). | Reconstruction *Point-in-Time* stricte filtrant `finished_at < current_match.kickoff_at` + cotes filtrées `captured_at < current_match.kickoff_at`. |
| **Data leakage (Fuite de données)** | Calibrer une stratégie sur les mêmes données qui servent à prouver sa rentabilité. | Séparation chronologique stricte **Train (In-Sample) / Validation (Out-of-Sample)** et **Walk-Forward** (jamais de split aléatoire sur séries temporelles). |
| **Simultaneous Exposure Bias** | Réinvestir immédiatement les gains d'un match de 15h00 dans un autre match de 15h00 avant que le premier soit terminé. | File d'événements chronologique distinguant `kickoff_at` (verrouillage de mise `stake_lock`) et `finished_at` (règlement du gain), exactement comme en simulation réelle. |
| **Missing Odds Distortion** | Remplacer des cotes historiques manquantes par des cotes théoriques artificielles ou des moyennes. | Rejet strict des matchs sans snapshot pré-match valide (`missing_odds_count` affiché) + alerte `HIGH_MISSING_ODDS_RATIO` si `> 20%` des matchs éligibles manquent de cotes. |
| **Small Sample Illusion** | Croire qu'un Yield de +28 % sur 12 paris prouve une stratégie gagnante. | Alerte obligatoire `LOW_SAMPLE_SIZE` si `decided_bets < min_sample_size` (défaut `30`, configurable jusqu'à `100` pour un niveau de confiance supérieur). |
| **Survivorship / Cherry-Picking** | Ne sélectionner a posteriori que les compétitions ou équipes qui ont surperformé. | Affichage transparent de l'univers exact filtré (compétitions, nombre total de matchs évalués vs pariés, taux de sélectivité) dans le rapport et les exports. |
| **Overfitting (Sur-ajustement)** | Empiler 15 conditions hyper-spécifiques qui collent au bruit passé. | Comparaison automatique des KPI *In-Sample* vs *Out-of-Sample* + indicateur de complexité (nombre de conditions vs nombre de paris) + alerte `OVERFITTING_RISK`. |

---

## 4. Méthodologies de validation : Train/Validation & Walk-Forward

### 4.1 Split chronologique Train / Validation (Plans `pro`, `premium`)
- L'utilisateur définit un ratio chronologique (ex. **70 % Train / 30 % Validation**) ou une date pivot explicite `split_date_utc`.
- Le moteur calcule séparément tous les KPI (Yield, ROI, Drawdown, Win Rate, nombre de paris) sur :
  1. **Période Train (*In-Sample*)** : `[date_from, split_date)`
  2. **Période Validation (*Out-of-Sample*)** : `[split_date, date_to]`
  3. **Période Globale** : `[date_from, date_to]`
- **Règle d'alerte `OVERFITTING_RISK`** : Déclenchée si `train_decided_bets >= 20` et `val_decided_bets >= 10` et l'une des conditions suivantes est vraie :
  - `train_yield_pct > 0` ET `val_yield_pct < 0`, ou
  - `train_yield_pct > 5.0` ET `val_yield_pct < (train_yield_pct * 0.50)`.

### 4.2 Test Walk-Forward glissant (Plan `premium`)
- Découpe la plage historique en $K$ fenêtres chronologiques successives (ex. fenêtres glissantes de 6 mois d'entraînement suivis de 3 mois de validation, ou fenêtres expansives).
- Pour chaque fenêtre $k \in \{1..K\}$, le moteur rapporte indépendamment les métriques *In-Sample* et *Out-of-Sample*, puis agrège la **courbe d'équité Out-of-Sample concaténée** et le **taux de fenêtres profitables** (ex. `4/6 fenêtres Out-of-Sample positives`).
- Cela mesure la **stabilité temporelle** de la stratégie à travers différentes saisons et régimes de marché.

---

## 5. Cycle de vie asynchrone, annulation et quotas

### 5.1 États d'un `backtest_run`

```mermaid
stateDiagram-v2
    [*] --> queued : "Création run & dispatch Redis"
    queued --> running : "Prise en charge Worker"
    queued --> cancelled : "Annulation utilisateur avant exécution"
    running --> completed : "Calcul terminé & résultats persistés"
    running --> failed : "Erreur technique / Timeout (quota remboursé)"
    running --> cancelled : "Annulation coopérative détectée en cours de run"
```

### 5.2 Annulation coopérative et résilience
- Entre chaque lot de 100 matchs traités, le worker vérifie un drapeau Redis `backtest:cancel:{run_id}` et met à jour `progress_pct` (0 à 100).
- En cas d'annulation détectée, le worker stoppe proprement, nettoie les résultats partiels et passe le run à `cancelled`.
- Timeout maximal par job configurable selon le plan (ex. 120s sur `free`/`starter`, 300s sur `pro`, 600s sur `premium`).
- En cas d'erreur technique (`failed`), le quota mensuel est automatiquement recrédité (`RG-044`), l'erreur technique est loguée côté serveur (sans exposer de stacktrace à l'utilisateur) et une notification `BacktestFailedNotification` est envoyée.

---

## 6. Transparence des données et avertissements obligatoires

Tout rapport de backtest (API, Web, Mobile, export CSV/PDF) embarque un objet `diagnostics` structuré :

```json
{
  "data_origin_breakdown": {
    "verified_historical": 1420,
    "live_provider": 85,
    "synthetic_dev": 0
  },
  "matches_in_universe": 1505,
  "matches_missing_odds": 62,
  "matches_insufficient_history": 110,
  "bets_simulated": 148,
  "bets_decided": 144,
  "bets_refunded": 4,
  "min_sample_size_threshold": 30,
  "warnings": [
    {
      "code": "OVERFITTING_RISK",
      "severity": "warning",
      "message_key": "backtest.warnings.overfitting_risk"
    }
  ],
  "disclaimer_key": "legal.past_performance_disclaimer"
}
```
