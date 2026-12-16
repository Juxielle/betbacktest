# Gestion des Stratégies — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : `Strategy`  
> **Règles liées** : `RG-036`, `RG-039`, `RG-052`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Rôle du module Stratégies

Une **stratégie** dans BETLAB est une règle de sélection de paris sportifs **formelle, structurée, versionnée et reproductible**, destinée à être évaluée sans biais par le moteur de backtesting (et utilisable comme aide à la décision pour les simulations manuelles).

Contrairement à des filtres textuels libres ou des scripts dangereux, BETLAB représente chaque stratégie comme un **arbre syntaxique abstrait contrôlé (AST-like)** composé de groupes logiques (`strategy_condition_groups`) et de conditions typées (`strategy_conditions`).

---

## 2. Modèle de données logique d'une stratégie

```mermaid
classDiagram
    class Strategy {
        +UUID id
        +UUID user_id
        +String name
        +String description
        +UUID sport_id
        +String target_market_code
        +String target_selection_code
        +Decimal target_line_value
        +String staking_method
        +JSON staking_config
        +Integer current_version
        +String status
    }

    class StrategyVersion {
        +UUID id
        +UUID strategy_id
        +Integer version_number
        +Boolean is_locked
        +JSON compiled_snapshot
        +DateTime created_at
    }

    class StrategyConditionGroup {
        +UUID id
        +UUID strategy_version_id
        +UUID parent_group_id
        +String logical_operator
        +Integer sort_order
    }

    class StrategyCondition {
        +UUID id
        +UUID group_id
        +String metric_key
        +String operator
        +JSON value_payload
        +Integer sort_order
    }

    Strategy "1" --> "1..*" StrategyVersion : "possède"
    StrategyVersion "1" --> "1..*" StrategyConditionGroup : "contient"
    StrategyConditionGroup "0..1" --> "0..*" StrategyConditionGroup : "sous-groupes (profondeur max 3)"
    StrategyConditionGroup "1" --> "1..*" StrategyCondition : "évalue"
```

### 2.1 Attributs de ciblage d'une stratégie
Chaque stratégie déclare explicitement ce qu'elle parie lorsque ses conditions sont remplies :
- `sport_id` : Sport ciblé (Football en V1).
- `target_market_code` : Un des 9 marchés initiaux (`1X2`, `DOUBLE_CHANCE`, `OVER_GOALS`, `UNDER_GOALS`, `BTTS`, `EXACT_SCORE`, `TOTAL_GOALS_RANGE`, `HALFTIME_RESULT`, `HT_FT`).
- `target_selection_code` : Issue ciblée (`HOME`, `DRAW`, `AWAY`, `1X`, `X2`, `12`, `OVER`, `UNDER`, `YES`, `NO`, etc.).
- `target_line_value` : Optionnel selon le marché (ex. `2.5` pour `OVER_GOALS`).
- `staking_method` & `staking_config` : Méthode de mise associée par défaut (surchargeable au lancement d'un backtest).

---

## 3. Système extensible de conditions (`AND` / `OR` et 8 opérateurs)

### 3.1 Groupes logiques (`strategy_condition_groups`)
- Opérateurs logiques autorisés : `AND`, `OR`.
- Imbrication autorisée jusqu'à une **profondeur maximale de 3 niveaux** (évitant les arbres dégénérés et garantissant un coût d'évaluation linéaire $O(k)$).
- Exemple : `(Cote pré-match BETWEEN [1.75, 2.35]) AND ( (Moyenne buts domicile >= 1.8) OR (Série victoires domicile >= 3) )`.

### 3.2 Les 8 opérateurs officiels (`strategy_conditions.operator`)

| Opérateur | Nom | Types de métriques compatibles | Format attendu de `value_payload` | Exemple |
| :--- | :--- | :--- | :--- | :--- |
| **`eq`** | Égal à (`=`) | `numeric`, `string`, `enum`, `boolean` | `{"value": ...}` | `competition_code eq "FRA_L1"` |
| **`neq`** | Différent de (`!=`) | `numeric`, `string`, `enum`, `boolean` | `{"value": ...}` | `match_stage neq "friendly"` |
| **`gt`** | Strictement supérieur (`>`) | `numeric` | `{"value": 1.80}` | `prematch_odds gt 1.80` |
| **`lt`** | Strictement inférieur (`<`) | `numeric` | `{"value": 2.50}` | `prematch_odds lt 2.50` |
| **`gte`** | Supérieur ou égal (`>=`) | `numeric` | `{"value": 5}` | `home_matches_played_season gte 5` |
| **`lte`** | Inférieur ou égal (`<=`) | `numeric` | `{"value": 4}` | `home_league_rank lte 4` |
| **`between`** | Compris entre (inclusif) | `numeric` | `{"min": 1.70, "max": 2.40}` | `prematch_odds between [1.70, 2.40]` |
| **`contains`** | Contient / Appartient à | `array_enum`, `string` | `{"values": [...]}` ou `{"value": "..."}` | `competition_id contains ["uuid1", "uuid2"]` |

### 3.3 Catalogue initial des métriques autorisées (Registre Liste Blanche)

Toutes les métriques sont calculées exclusivement en mode **Point-in-Time** avant `match.kickoff_at` (`RG-037`) via un registre extensible `MetricRegistry` :

| Catégorie | `metric_key` | Type | Description point-in-time |
| :--- | :--- | :---: | :--- |
| **Marché & Cotes** | `prematch_odds` | `numeric` | Cote pré-match de la sélection ciblée (`captured_at < kickoff_at`) |
| **Marché & Cotes** | `implied_probability_pct` | `numeric` | Probabilité implicite brute $(1 / o) \times 100$ |
| **Marché & Cotes** | `home_win_odds` / `draw_odds` / `away_win_odds` | `numeric` | Cotes 1X2 pré-match du match (pour détecter favori/outsider) |
| **Contexte Match** | `competition_id` | `array_enum` | Identifiant(s) de compétition(s) ciblée(s) |
| **Contexte Match** | `season_round` | `numeric` | Numéro de journée de championnat |
| **Contexte Match** | `rest_days_home` / `rest_days_away` | `numeric` | Jours de repos depuis le dernier match officiel |
| **Classement (PiT)** | `home_league_rank` / `away_league_rank` | `numeric` | Rang au classement recalculé strictement avant `kickoff_at` |
| **Classement (PiT)** | `rank_diff_home_away` | `numeric` | `away_league_rank - home_league_rank` (positif si domicile mieux classé) |
| **Forme récente (PiT)** | `home_form_points_last_5` / `away_form_points_last_5` | `numeric` | Points pris sur les 5 derniers matchs terminés avant `kickoff_at` |
| **Forme récente (PiT)** | `home_win_streak` / `away_loss_streak` | `numeric` | Série en cours de victoires / défaites |
| **Buts (PiT)** | `home_avg_goals_scored_last_5` / `away_avg_goals_conceded_last_5` | `numeric` | Moyennes de buts marqués/encaissés sur les $N$ derniers matchs ($N \in \{5, 10\}$) |
| **Buts (PiT)** | `combined_btts_rate_last_5_pct` | `numeric` | Pourcentage combiné de matchs avec BTTS des deux équipes sur les 5 derniers matchs |
| **Buts (PiT)** | `combined_over_2_5_rate_last_5_pct` | `numeric` | Pourcentage combiné de matchs Over 2.5 des deux équipes sur les 5 derniers matchs |
| **Face-à-face (PiT)** | `h2h_matches_count` / `h2h_home_win_rate_pct` | `numeric` | Statistiques des confrontations directes strictement antérieures à `kickoff_at` |

### 3.4 Exemple JSON canonique d'une stratégie

```json
{
  "name": "Value Over 2.5 — Attaques en forme",
  "sport_code": "football",
  "target_market_code": "OVER_GOALS",
  "target_selection_code": "OVER",
  "target_line_value": "2.5000",
  "staking_method": "percentage",
  "staking_config": {
    "percentage": "2.0000",
    "max_bankroll_pct": "5.0000"
  },
  "root_group": {
    "logical_operator": "AND",
    "conditions": [
      {
        "metric_key": "prematch_odds",
        "operator": "between",
        "value_payload": { "min": "1.7500", "max": "2.4000" }
      },
      {
        "metric_key": "season_round",
        "operator": "gte",
        "value_payload": { "value": 6 }
      }
    ],
    "children": [
      {
        "logical_operator": "OR",
        "conditions": [
          {
            "metric_key": "home_avg_goals_scored_last_5",
            "operator": "gte",
            "value_payload": { "value": "1.8000" }
          },
          {
            "metric_key": "combined_over_2_5_rate_last_5_pct",
            "operator": "gte",
            "value_payload": { "value": "65.0000" }
          }
        ]
      }
    ]
  }
}
```

---

## 4. Sécurité contre les injections SQL et exécutions arbitraires (`RG-036`)

1. **Aucune évaluation dynamique** : Le moteur n'utilise jamais `eval()`, `exec()`, ni de construction dynamique de clauses `WHERE raw` à partir de chaînes utilisateur.
2. **Liste blanche stricte (`MetricRegistry`)** : Chaque `metric_key` est validée contre une énumération PHP typée et résolue par un évaluateur dédié en mémoire sur un DTO `PointInTimeMatchContext`.
3. **Validation de compatibilité `(metric_key, operator, value_payload)`** : Par exemple, appliquer `between` sur un booléen ou `contains` sur un décimal est immédiatement rejeté en `422 Unprocessable Entity` par le `StrategyValidator`.
4. **Bornage de complexité** : Le nombre maximal de conditions (`max_conditions_per_strategy` issu de `plan_features`) et la profondeur maximale d'imbrication (`3`) protègent le worker contre les attaques par déni de service algorithmique.

---

## 5. Versionnement et immutabilité durant les backtests (`RG-039`)

- Lorsqu'une stratégie est créée, elle démarre en `version_number = 1` (`is_locked = false`).
- Dès qu'un `backtest_run` référence cette version, `is_locked` passe à `true` et un `compiled_snapshot` JSON complet est conservé sur le `backtest_run`.
- Si l'utilisateur modifie ensuite la stratégie, le système crée automatiquement une **nouvelle version** (`version_number = 2`) sans altérer `v1`.
- Conséquence : L'utilisateur peut comparer les performances de la `v1` et de la `v2` sur exactement la même période historique, avec une traçabilité scientifique totale.

---

## 6. Comparaison de stratégies et règles anti-classement trompeur (`UC-029`)

Le comparateur multi-stratégies (disponible sur les plans `pro` et `premium`) permet d'analyser jusqu'à 5 runs côte à côte. Afin d'éviter les conclusions naïves ou trompeuses, les règles suivantes sont imposées :

1. **Pas de classement unique sur le seul profit brut ou le Win Rate** : Le tableau comparatif met systématiquement en parallèle :
   - `Yield %` (efficacité par unité risquée)
   - `ROI %` (rendement sur capital initial)
   - `Max Drawdown %` (risque maximal subi)
   - `Nombre de paris décidés` (robustesse de l'échantillon)
   - `Win Rate %` et `Cote moyenne` (toujours affichés ensemble, car un Win Rate de 80 % à cote 1.20 est perdant !)
   - `Yield Out-of-Sample %` (si split/walk-forward disponible)
2. **Contrôle d'homogénéité obligatoire** : Si l'utilisateur compare deux runs exécutés sur des périodes différentes, des compétitions différentes ou des méthodes de mise différentes, l'interface affiche un badge d'alerte explicite : *« Comparaison hétérogène : les périodes, univers de matchs ou méthodes de mise diffèrent. »*
3. **Signalement de faible échantillon** : Toute stratégie affichant `decided_bets < min_sample_size` (défaut `30`) est visuellement marquée *« Échantillon insuffisant — non significatif »* et ne peut pas recevoir de badge « Meilleure performance ».
