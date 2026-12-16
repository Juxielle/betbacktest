# Workflow — Création & Versionnage d'une Stratégie Quantitative

> **Identifiant** : `WF-005` | **Domaine** : Strategies & Subscriptions  
> **Objectif** : Permettre à un utilisateur de concevoir une stratégie de backtesting structurée par groupes de conditions logiques (`AND` / `OR`), validée strictement contre un schéma déclaratif (zéro code arbitraire), soumise aux quotas de son abonnement et persistée sous forme de **snapshots de versions immuables** afin que chaque backtest passé reste 100 % reproductible.

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteurs** | Utilisateur authentifié (`user`), API Laravel (`StrategyValidatorService`), Base de données |
| **Préconditions** | Quota `max_strategies` non dépassé pour une création (`EnsurePlanQuota:max_strategies`) ; accès aux filtres avancés contrôlé selon `plan_features`. |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    actor User as Utilisateur (Web / Flutter)
    participant API as API Laravel (/api/v1)
    participant Quota as EnsurePlanQuota
    participant Schema as StrategySchemaValidator
    participant DB as Base de donnees (ACID)

    User->>API: GET /api/v1/strategies/condition-schema
    API-->>User: 200 OK (indicateurs point-in-time, operateurs, marches, methodes staking autorises)

    Note over User: Construction visuelle des groupes AND / OR dans le Strategy Builder
    User->>API: POST /api/v1/strategies (name, universe, target_market, condition_tree, staking_config, risk_rules)
    API->>Quota: Verification usage strategies actives < plan_features.max_strategies
    alt Quota depasse
        Quota-->>User: 422 QUOTA_STRATEGIES_EXCEEDED
    else Quota OK
        API->>Schema: Validation recursive arbre AND/OR (profondeur max, liste blanche champs/operateurs, anti-injection)
        alt Schema invalide ou expression dangereuse
            Schema-->>User: 422 BACKTEST_INVALID_CONDITION_SCHEMA
        else Schema valide
            API->>DB: BEGIN TRANSACTION
            API->>DB: INSERT strategies (id, user_id, name, current_version=1, is_active=true)
            API->>DB: INSERT strategy_versions (strategy_id, version=1, definition_json, definition_hash SHA-256)
            API->>DB: COMMIT TRANSACTION
            API-->>User: 201 Created { data: { strategy, version: 1 } }
        end
    end

    Note over User,DB: Modification ulterieure d'une strategie existante
    User->>API: PUT /api/v1/strategies/{id} (nouvelle definition)
    API->>API: Policy Ownership + StrategySchemaValidator
    API->>DB: BEGIN TRANSACTION
    API->>DB: INSERT strategy_versions (strategy_id, version=N+1, definition_json, definition_hash)
    API->>DB: UPDATE strategies SET current_version=N+1, updated_at=NOW()
    API->>DB: COMMIT TRANSACTION
    API-->>User: 200 OK { data: { strategy, version: N+1 } }
```

---

## 3. Structure canonique d'une stratégie déclarative (Zéro code arbitraire)

### 3.1 Règles de sécurité du moteur de conditions

- **RG-STRAT-001 (Déclaratif pur)** : Une stratégie est représentée exclusivement par un arbre JSON strict composé de groupes logiques (`"operator": "AND" | "OR"`) et de feuilles typées (`field`, `op`, `value`). Aucune chaîne exécutable, expression SQL, regex non bornée ou formule dynamique arbitraire n'est autorisée.
- **RG-STRAT-002 (Profondeur et cardinalité bornées)** : Profondeur maximale de l'arbre = **4 niveaux** ; nombre maximal de règles feuilles = **25** par stratégie (protection DoS CPU lors du backtest).
- **RG-STRAT-003 (Indicateurs strictement pré-match / point-in-time)** : Le schéma `GET /api/v1/strategies/condition-schema` n'expose **aucune** variable post-match (impossible de filtrer sur un score final ou des statistiques de fin de match -> prévention structurelle du *look-ahead bias*).

### 3.2 Exemple JSON validé

```json
{
  "name": "Value Home Favorites — Ligue 1 & Premier League",
  "description": "Cible les équipes à domicile en bonne forme avec cote pré-match entre 1.60 et 2.30.",
  "universe": {
    "sport_ids": ["10000000-0000-4000-8000-000000000001"],
    "competition_ids": [
      "20000000-0000-4000-8000-000000000001",
      "20000000-0000-4000-8000-000000000002"
    ]
  },
  "target": {
    "market_code": "1X2",
    "selection_code": "1"
  },
  "conditions": {
    "operator": "AND",
    "rules": [
      { "field": "prematch_odds", "op": "between", "value": ["1.6000", "2.3000"] },
      { "field": "home_last5_points", "op": "gte", "value": 10 },
      {
        "operator": "OR",
        "rules": [
          { "field": "away_last5_goals_conceded_avg", "op": "gte", "value": "1.60" },
          { "field": "home_xg_diff_last5", "op": "gte", "value": "0.50" }
        ]
      }
    ]
  },
  "staking": {
    "method": "percent_bankroll",
    "percent": "2.00",
    "min_stake": "5.00",
    "max_stake_percent": "5.00"
  },
  "risk_management": {
    "max_bets_per_day": 5,
    "stop_loss_drawdown_percent": "20.00"
  }
}
```

---

## 4. Immutabilité des versions (`strategy_versions`)

- Toute modification via `PUT /api/v1/strategies/{id}` ne **modifie jamais** les versions précédentes : elle incrémente `current_version` et crée un nouvel enregistrement dans `strategy_versions` muni d'un hash cryptographique `definition_hash` (SHA-256 du JSON canonisé).
- Lorsqu'un backtest est lancé (`POST /api/v1/backtests`), il référence immuablement `strategy_version_id`. Ainsi, consulter un rapport de backtest exécuté six mois plus tôt reflète toujours les paramètres exacts qui l'ont produit.
- Si l'utilisateur soumet un `PUT` dont le `definition_hash` est identique à la version courante (changement cosmétique de nom/description uniquement), aucune nouvelle version de logique n'est créée inutilement.

---

## 5. Cas d'erreur et branches alternatives

| Scénario | Code HTTP / Erreur | Comportement |
| :--- | :--- | :--- |
| Champ ou opérateur non présent dans `condition-schema` | `422 BACKTEST_INVALID_CONDITION_SCHEMA` | Rejet détaillant le chemin JSON fautif (`details.path`) |
| Tentative d'injection (`eval`, SQL, caractères interdits) | `422 BACKTEST_UNSAFE_EXPRESSION_REJECTED` | Rejet + journalisation sécurité |
| Quota `max_strategies` atteint | `422 QUOTA_STRATEGIES_EXCEEDED` | Invitation à archiver une stratégie ou upgrader le plan |
| Archivage d'une stratégie liée à des backtests existants | `204 No Content` (soft delete) | La stratégie est masquée de la liste active, mais ses `strategy_versions` et backtests restent consultables |
