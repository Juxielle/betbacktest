# Catalogue des Endpoints REST — BETLAB (`/api/v1/`)

> **Périmètre** : Inventaire exhaustif des endpoints REST de l'API `/api/v1/` regroupés par domaine métier, précisant les exigences d'authentification, de rôle RBAC, de fonctionnalité/quota d'abonnement, d'idempotence et les schémas JSON clés.

### Légende d'accès

- **Public (`visitor`)** : Accessible sans authentification (soumis au rate limiting IP).
- **Auth (`user`)** : Utilisateur authentifié actif (Cookie SPA ou Bearer Mobile), isolation stricte sur ses propres ressources via Laravel Policies.
- **Plan/Quota** : Contrôle serveur via `EnsurePlanFeature` / `EnsurePlanQuota` (piloté en base par `plans` et `plan_features`).
- **Idempotence** : `Idempotency-Key` obligatoire (UUID v4).
- **Admin (`admin` / `super_admin`)** : Accès réservé au back-office, toute mutation est inscrite dans `audit_logs`.

---

## 1. Domaine Auth, Profil & Appareils

| Méthode | URI | Accès | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Inscription compte + création portefeuille virtuel par défaut + plan `free` | `201`, `422`, `429` |
| `POST` | `/api/v1/auth/login` | Public | Connexion (cookie SPA ou Bearer lié à `device_uuid`) | `200`, `401`, `422`, `423`, `429` |
| `POST` | `/api/v1/auth/logout` | Auth | Déconnexion session courante ou révocation token courant | `204`, `401` |
| `POST` | `/api/v1/auth/logout-all` | Auth | Révocation globale de toutes les sessions et tokens mobiles | `204`, `401` |
| `POST` | `/api/v1/auth/refresh` | Auth (Mobile) | Rotation sécurisée du PAT mobile lié à `device_uuid` | `200`, `401` |
| `GET` | `/api/v1/auth/me` | Auth | Profil complet, rôles, permissions, plan actif, features & préférences | `200`, `401` |
| `POST` | `/api/v1/auth/password/forgot` | Public | Envoi lien de réinitialisation (réponse générique anti-énumération) | `200`, `422`, `429` |
| `POST` | `/api/v1/auth/password/reset` | Public | Réinitialisation mot de passe + révocation sessions/tokens | `200`, `400`, `422` |
| `POST` | `/api/v1/auth/email/verify` | Auth/Signé | Validation de l'adresse e-mail via lien signé temporaire | `200`, `400`, `403` |
| `POST` | `/api/v1/auth/email/resend` | Auth | Renvoi de l'e-mail de vérification (throttlé 1/min) | `200`, `429` |
| `GET` | `/api/v1/profile` | Auth | Lecture du profil utilisateur | `200`, `401` |
| `PATCH` | `/api/v1/profile` | Auth | Mise à jour nom, avatar, bio, pays | `200`, `422` |
| `DELETE` | `/api/v1/profile` | Auth | Demande de suppression / anonymisation RGPD du compte | `202`, `403`, `422` |
| `GET` | `/api/v1/preferences` | Auth | Lecture des préférences (`locale`, `timezone`, `odds_format`, alertes) | `200` |
| `PATCH` | `/api/v1/preferences` | Auth | Mise à jour des préférences d'affichage et notifications | `200`, `422` |
| `GET` | `/api/v1/devices` | Auth | Liste des appareils mobiles enregistrés (`user_devices`) | `200` |
| `PATCH` | `/api/v1/devices/{id}` | Auth | Mise à jour `push_token`, `app_version`, `device_name` | `200`, `403`, `404` |
| `DELETE` | `/api/v1/devices/{id}` | Auth | Révocation d'un appareil mobile et de son token Sanctum | `204`, `403`, `404` |

---

## 2. Domaine Sports, Matchs & Cotes

| Méthode | URI | Accès | Query Params principaux | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/sports` | Public | `filter[is_active]`, `sort` | Liste des sports disponibles (Football, Basketball, Tennis...) | `200` |
| `GET` | `/api/v1/countries` | Public | `filter[sport_id]`, `filter[search]` | Pays et zones géographiques | `200` |
| `GET` | `/api/v1/competitions` | Public | `filter[sport_id]`, `filter[country_id]`, `filter[tier]` | Compétitions / championnats et saisons actives | `200` |
| `GET` | `/api/v1/matches` | Public | `filter[sport_id,competition_id,status,kickoff_from,kickoff_to,data_origin]`, `sort`, `include` | Liste paginée des matchs à venir, en cours et terminés | `200`, `400` |
| `GET` | `/api/v1/matches/{id}` | Public | `include=competition,home_team,away_team,result` | Détail complet d'un match et de son statut officiel | `200`, `404` |
| `GET` | `/api/v1/matches/{id}/statistics` | Auth (`feature:advanced_match_stats` optionnel) | `as_of` (UTC) | Statistiques pré-match et post-match (forme, xG, H2H, buts) | `200`, `403`, `404` |
| `GET` | `/api/v1/matches/{id}/odds` | Public | `filter[market_code,bookmaker_code]`, `include_history` | Dernier snapshot de cotes (et courbe historique si autorisé par le plan) | `200`, `404` |
| `GET` | `/api/v1/markets` | Public | `filter[sport_id,is_active]` | Catalogue des 9 marchés canoniques et leurs sélections valides | `200` |
| `GET` | `/api/v1/odds` | Auth | `filter[match_id,market_code,min_odds,max_odds,kickoff_from,kickoff_to]` | Recherche transversale d'opportunités de cotes pré-match | `200`, `400` |

### Exemple de réponse — `GET /api/v1/matches/{id}/odds`

```json
{
  "data": {
    "match_id": "f4a12b30-1122-4c33-9d44-556677889900",
    "kickoff_at": "2026-05-17T19:00:00Z",
    "data_origin": "live_provider",
    "markets": [
      {
        "market_code": "1X2",
        "market_name": "Résultat final",
        "selections": [
          {
            "odds_snapshot_id": "11111111-2222-4333-8444-555555555555",
            "selection_code": "1",
            "label": "Paris Saint-Germain",
            "odds": "1.6500",
            "implied_probability": "60.61",
            "captured_at": "2026-05-14T14:55:00Z"
          },
          {
            "odds_snapshot_id": "11111111-2222-4333-8444-555555555556",
            "selection_code": "X",
            "label": "Match nul",
            "odds": "4.1000",
            "implied_probability": "24.39",
            "captured_at": "2026-05-14T14:55:00Z"
          },
          {
            "odds_snapshot_id": "11111111-2222-4333-8444-555555555557",
            "selection_code": "2",
            "label": "Olympique de Marseille",
            "odds": "5.2000",
            "implied_probability": "19.23",
            "captured_at": "2026-05-14T14:55:00Z"
          }
        ]
      }
    ]
  },
  "meta": {
    "request_id": "req_01J9X8E1F2G3H4J5K6L7",
    "timestamp": "2026-05-14T15:05:00Z"
  }
}
```

---

## 3. Domaine Bankroll & Staking Virtuel

| Méthode | URI | Accès | Exigences spéciales | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/portfolios` | Auth | Policy ownership | Liste des portefeuilles virtuels de l'utilisateur | `200` |
| `POST` | `/api/v1/portfolios` | Auth | `Idempotency-Key`, Quota `max_portfolios` | Création d'un portefeuille virtuel + écriture `initial_capital` | `201`, `400`, `409`, `422` |
| `GET` | `/api/v1/portfolios/{id}` | Auth | Policy ownership | Détail d'un portefeuille (soldes, ROI, Max Drawdown, courbe) | `200`, `403`, `404` |
| `PATCH` | `/api/v1/portfolios/{id}` | Auth | Policy ownership | Modification nom, règles de stop-loss virtuel, méthode staking par défaut | `200`, `403`, `422` |
| `DELETE` | `/api/v1/portfolios/{id}` | Auth | Policy ownership | Archivage logique (interdit s'il reste des tickets `open` ou si portefeuille par défaut unique) | `204`, `409` |
| `GET` | `/api/v1/portfolios/{id}/transactions` | Auth | Policy ownership, cursor/page | Journal immuable (ledger) des mouvements virtuels | `200`, `403`, `404` |
| `POST` | `/api/v1/portfolios/{id}/reconcile` | Auth | Policy ownership | Vérification d'intégrité `SUM(transactions) === current_balance` | `200`, `403`, `409` |
| `POST` | `/api/v1/staking/preview` | Auth | — | Calcul simulé de mise (Flat, % Bankroll, Kelly, Fractional Kelly, Fibonacci) | `200`, `422` |

### Exemple de requête / réponse — `POST /api/v1/staking/preview`

**Requête**
```json
{
  "portfolio_id": "9c2e1f40-6d71-4a9b-8e42-1b8d4c3e2a10",
  "method": "fractional_kelly",
  "odds": "2.2500",
  "estimated_probability": "0.5200",
  "kelly_fraction": "0.25",
  "max_stake_percent": "5.00"
}
```

**Réponse `200 OK`**
```json
{
  "data": {
    "method": "fractional_kelly",
    "available_balance": "1092.50",
    "edge_percent": "17.00",
    "full_kelly_percent": "13.60",
    "recommended_percent": "3.40",
    "recommended_stake": "37.15",
    "potential_payout": "83.59",
    "potential_profit": "46.44",
    "capped_by_risk_limit": false
  },
  "meta": {
    "request_id": "req_01J9X8F4G5H6J7K8L9M0",
    "timestamp": "2026-05-14T15:06:12Z"
  }
}
```

---

## 4. Domaine Simulation de Tickets & Analytics

| Méthode | URI | Accès | Exigences spéciales | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/tickets` | Auth | `filter[portfolio_id,status,type,date_from,date_to]`, `sort` | Historique paginé des tickets virtuels | `200` |
| `POST` | `/api/v1/tickets` | Auth | Policy portfolio | Création d'un ticket en statut `draft` (simple ou combiné) | `201`, `422` |
| `GET` | `/api/v1/tickets/{id}` | Auth | Policy ownership | Détail complet d'un ticket, de ses `virtual_bets` et de son `ticket_settlement` | `200`, `403`, `404` |
| `PATCH` | `/api/v1/tickets/{id}` | Auth | Statut `draft` uniquement | Ajout/retrait de sélections ou modification de mise d'un brouillon | `200`, `409`, `422` |
| `DELETE` | `/api/v1/tickets/{id}` | Auth | Statut `draft` uniquement | Suppression d'un ticket brouillon | `204`, `409` |
| `POST` | `/api/v1/tickets/{id}/validate` | Auth | `Idempotency-Key`, Email vérifié | Validation définitive : contrôle pré-match, verrouillage `odds_snapshot_id`, écriture `stake_lock` | `200`, `400`, `409`, `422` |
| `POST` | `/api/v1/tickets/{id}/cancel` | Auth | Avant coup d'envoi + politique d'annulation | Annulation d'un ticket avant le premier match (`stake_release` + `virtual_refund`) | `200`, `409` |
| `GET` | `/api/v1/analytics/overview` | Auth | `filter[portfolio_id,date_from,date_to]` | KPI globaux : ROI, Yield, Winrate, Profit net, Max Drawdown, Série max, CLV | `200` |
| `GET` | `/api/v1/analytics/breakdown` | Auth | `group_by=sport|competition|market|odds_range|day_of_week` | Ventilation analytique des performances simulées | `200`, `400`, `403` |

### Exemple de requête / réponse — `POST /api/v1/tickets/{id}/validate`

**Requête** (`Idempotency-Key: 2f8a1c3d-5e6f-47a8-9b0c-1d2e3f4a5b6c`)
```json
{
  "accept_odds_movement": false,
  "client_expected_total_odds": "3.0525"
}
```

**Réponse `200 OK`**
```json
{
  "data": {
    "id": "c7d8e9f0-1a2b-4c3d-8e5f-6a7b8c9d0e1f",
    "portfolio_id": "9c2e1f40-6d71-4a9b-8e42-1b8d4c3e2a10",
    "type": "accumulator",
    "status": "open",
    "stake": "25.00",
    "total_odds": "3.0525",
    "potential_payout": "76.31",
    "validated_at": "2026-05-14T15:10:04Z",
    "bets": [
      {
        "id": "b1000000-0000-4000-8000-000000000001",
        "match_id": "f4a12b30-1122-4c33-9d44-556677889900",
        "market_code": "1X2",
        "selection_code": "1",
        "odds_snapshot_id": "11111111-2222-4333-8444-555555555555",
        "locked_odds": "1.6500",
        "status": "pending"
      },
      {
        "id": "b1000000-0000-4000-8000-000000000002",
        "match_id": "a9b8c7d6-5e4f-43a2-9b1c-0d9e8f7a6b5c",
        "market_code": "OVER_UNDER",
        "selection_code": "O2.5",
        "odds_snapshot_id": "22222222-3333-4444-8555-666666666666",
        "locked_odds": "1.8500",
        "status": "pending"
      }
    ]
  },
  "meta": {
    "request_id": "req_01J9X8G1H2J3K4L5M6N7",
    "timestamp": "2026-05-14T15:10:04Z"
  }
}
```

---

## 5. Domaine Stratégies & Backtesting Quantitatif

| Méthode | URI | Accès | Exigences spéciales | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/strategies` | Auth | Policy ownership | Liste des stratégies de l'utilisateur et versions actives | `200` |
| `POST` | `/api/v1/strategies` | Auth | Quota `max_strategies` | Création d'une stratégie structurée (groupes `AND`/`OR`, staking, gestion risque) | `201`, `422` |
| `GET` | `/api/v1/strategies/{id}` | Auth | Policy ownership | Détail complet de la stratégie et historique de versions | `200`, `403`, `404` |
| `PUT` | `/api/v1/strategies/{id}` | Auth | Policy ownership | Mise à jour créant un nouveau snapshot de version immuable | `200`, `422` |
| `DELETE` | `/api/v1/strategies/{id}` | Auth | Policy ownership | Archivage logique (préserve les backtests historiques liés) | `204`, `403` |
| `GET` | `/api/v1/strategies/condition-schema` | Auth | — | Schéma JSON des indicateurs, opérateurs et types autorisés pour le constructeur | `200` |
| `GET` | `/api/v1/backtests` | Auth | `filter[strategy_id,status]`, `sort` | Liste des backtests exécutés / en cours | `200` |
| `POST` | `/api/v1/backtests` | Auth | `Idempotency-Key`, Quota `max_backtests_per_month`, Feature Walk-Forward si demandé | Soumission asynchrone d'un `RunBacktestJob` | `202`, `400`, `403`, `409`, `422` |
| `GET` | `/api/v1/backtests/{id}` | Auth | Policy ownership | Statut, progression (%), KPI globaux, courbe d'équité, métriques Train/Val/Walk-Forward | `200`, `403`, `404` |
| `GET` | `/api/v1/backtests/{id}/bets` | Auth | Policy ownership, cursor/page | Liste chronologique détaillée de chaque pari simulé du backtest | `200`, `403`, `404` |
| `POST` | `/api/v1/backtests/{id}/cancel` | Auth | Statut `queued` ou `running` | Demande d'annulation coopérative d'un backtest en cours | `200`, `409` |
| `POST` | `/api/v1/backtests/{id}/export` | Auth | Feature `export_csv_pdf` | Génération asynchrone d'un rapport CSV ou PDF signé (URL temporaire) | `202`, `403`, `404` |
| `POST` | `/api/v1/strategy-comparisons` | Auth | Feature `strategy_comparison` | Comparaison multi-stratégies sur une période et un univers de matchs identiques | `200`, `403`, `422` |

### Exemple de requête — `POST /api/v1/backtests`

```json
{
  "strategy_id": "e1f2a3b4-c5d6-47e8-9f0a-1b2c3d4e5f6a",
  "initial_capital": "1000.00",
  "currency": "EUR",
  "date_from": "2023-08-01",
  "date_to": "2026-05-01",
  "data_origin_policy": ["live_provider", "verified_historical"],
  "validation_mode": "walk_forward",
  "walk_forward_config": {
    "train_months": 12,
    "test_months": 3,
    "step_months": 3
  },
  "slippage_bps": 50
}
```

**Réponse `202 Accepted`**
```json
{
  "data": {
    "id": "bt998877-6655-4433-8222-11110000aaaa",
    "strategy_id": "e1f2a3b4-c5d6-47e8-9f0a-1b2c3d4e5f6a",
    "strategy_version": 3,
    "status": "queued",
    "progress_percent": 0,
    "created_at": "2026-05-14T15:15:00Z"
  },
  "meta": {
    "request_id": "req_01J9X8H5J6K7L8M9N0P1",
    "timestamp": "2026-05-14T15:15:00Z"
  }
}
```

---

## 6. Domaine Challenges, Gamification & Notifications

| Méthode | URI | Accès | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/challenges` | Public / Auth | Liste des challenges virtuels actifs, à venir et archivés | `200` |
| `GET` | `/api/v1/challenges/{id}` | Public / Auth | Règlement, critères de classement, dates et dotation virtuelle/badges | `200`, `404` |
| `POST` | `/api/v1/challenges/{id}/join` | Auth (Email vérifié) | Inscription à un challenge (création d'un portefeuille dédié isolé) | `201`, `403`, `409` |
| `GET` | `/api/v1/challenges/{id}/leaderboard` | Public / Auth | Classement paginé (ROI, Yield, nombre minimum de paris qualifiants) | `200`, `404` |
| `GET` | `/api/v1/gamification/profile` | Auth | Niveau, XP, badges débloqués, séries de discipline | `200` |
| `GET` | `/api/v1/notifications` | Auth | Boîte de réception paginée (règlements tickets, fin backtests, alertes sync) | `200` |
| `POST` | `/api/v1/notifications/{id}/read` | Auth | Marquer une notification comme lue | `200`, `403`, `404` |
| `POST` | `/api/v1/notifications/read-all` | Auth | Marquer toutes les notifications comme lues | `200` |

---

## 7. Domaine Abonnements & Facturation SaaS

> **Important** : Les abonnements concernent exclusivement l'accès aux fonctionnalités analytiques SaaS de BETLAB (aucun dépôt ni retrait d'argent de pari).

| Méthode | URI | Accès | Exigences spéciales | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/plans` | Public | — | Liste des plans actifs (`free`, `starter`, `pro`, `premium`) et matrice `plan_features` | `200` |
| `GET` | `/api/v1/subscription` | Auth | — | Abonnement actif, période, quotas consommés vs limites | `200` |
| `POST` | `/api/v1/subscriptions` | Auth | `Idempotency-Key`, Email vérifié | Initialisation d'une souscription (retourne `checkout_url` ou `client_secret` via `PaymentGatewayInterface`) | `201`, `400`, `409`, `422` |
| `POST` | `/api/v1/subscriptions/cancel` | Auth | — | Résiliation en fin de période en cours (`cancel_at_period_end = true`) | `200`, `409` |
| `POST` | `/api/v1/subscriptions/change-plan` | Auth | — | Upgrade immédiat avec prorata ou downgrade programmé en fin de cycle | `200`, `409`, `422` |
| `POST` | `/api/v1/coupons/validate` | Auth | — | Vérification d'un code promotionnel sur un plan donné et calcul de remise | `200`, `422` |
| `GET` | `/api/v1/invoices` | Auth | Policy ownership | Historique paginé des factures SaaS et lien de téléchargement PDF | `200` |
| `POST` | `/api/v1/webhooks/payments/{provider}` | Webhook Signé | HMAC Signature + Anti-replay | Réception serveur des événements Stripe / Flutterwave / Mobile Money | `200`, `400`, `401` |

---

## 8. Domaine Synchronisation Mobile Offline-First

| Méthode | URI | Accès | Exigences spéciales | Description | Codes HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/sync` | Auth (Mobile) | `Idempotency-Key`, `X-Device-UUID` | Envoi en lot (batch) des mutations offline (`client_mutation_id`, opérations ordonnées) | `200`, `400`, `401`, `409` |
| `GET` | `/api/v1/sync/pull` | Auth (Mobile) | `X-Device-UUID`, `since=<ISO-UTC>`, `cursor` | Récupération différentielle (delta) des entités modifiées depuis le dernier curseur | `200`, `401` |
| `GET` | `/api/v1/sync/status` | Auth (Mobile) | `X-Device-UUID` | État de santé de la synchro appareil, dernier curseur serveur et anomalies en attente | `200`, `401` |

### Exemple de réponse — `POST /api/v1/sync`

```json
{
  "data": {
    "batch_id": "sync_01J9X8J2K3L4M5N6",
    "server_timestamp": "2026-05-14T15:25:00Z",
    "results": [
      {
        "client_mutation_id": "mut_001",
        "entity_type": "portfolio",
        "status": "applied",
        "client_temp_id": "tmp_pf_99",
        "server_id": "9c2e1f40-6d71-4a9b-8e42-1b8d4c3e2a99"
      },
      {
        "client_mutation_id": "mut_002",
        "entity_type": "ticket_validate",
        "status": "rejected",
        "error_code": "KICKOFF_PASSED_BEFORE_SYNC",
        "message": "Le match f4a12b30 a démarré avant la réception de la synchronisation."
      }
    ]
  },
  "meta": {
    "request_id": "req_01J9X8J2K3L4M5N6P7Q8",
    "timestamp": "2026-05-14T15:25:00Z"
  }
}
```

---

## 9. Domaine Administration (`/api/v1/admin/...`)

Tous les endpoints ci-dessous exigent le rôle `admin` ou `super_admin` (contrôlé par middleware RBAC + permissions granulaires) et journalisent chaque action d'écriture dans `audit_logs`.

| Méthode | URI | Rôle minimal | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/dashboard/kpis` | `admin` | KPI SaaS : utilisateurs actifs, MRR/ARR abonnements, backtests/24h, santé providers |
| `GET` / `PATCH` | `/api/v1/admin/users`, `/api/v1/admin/users/{id}` | `admin` | Recherche, inspection, suspension/réactivation de comptes utilisateurs |
| `POST` | `/api/v1/admin/users/{id}/impersonate-audit` | `super_admin` | Vue lecture seule auditée du support (aucune mutation de compte utilisateur autorisée) |
| `GET` / `POST` / `PATCH` | `/api/v1/admin/roles`, `/api/v1/admin/permissions` | `super_admin` | Gestion des rôles RBAC et matrice des permissions |
| `POST` | `/api/v1/admin/admins` | `super_admin` | Création ou révocation d'un compte `admin` |
| `GET` / `POST` / `PATCH` | `/api/v1/admin/plans`, `/api/v1/admin/plans/{id}/features` | `admin` (`super_admin` pour tarifs) | Configuration dynamique des paliers (`free`, `starter`, `pro`, `premium`) et limites |
| `GET` / `PATCH` | `/api/v1/admin/subscriptions`, `/api/v1/admin/subscriptions/{id}` | `admin` | Suivi abonnements, prolongation manuelle justifiée, gestion `past_due` |
| `CRUD` | `/api/v1/admin/sports`, `/competitions`, `/matches`, `/markets` | `admin` | Gestion du référentiel sportif, correction manuelle tracée (`data_origin: manual_admin`) |
| `GET` / `PATCH` | `/api/v1/admin/providers`, `/api/v1/admin/providers/{id}` | `super_admin` | Configuration des fournisseurs sportifs/cotes (secrets stockés chiffrés, jamais renvoyés en clair) |
| `POST` | `/api/v1/admin/providers/{id}/sync` | `admin` | Déclenchement manuel asynchrone d'une ingestion de matchs/cotes/résultats |
| `GET` | `/api/v1/admin/providers/logs` | `admin` | Journaux d'ingestion, quotas consommés, anomalies et taux d'erreurs |
| `POST` | `/api/v1/admin/tickets/{id}/resettle` | `admin` | Re-règlement audité d'un ticket suite à une correction officielle de score (motif obligatoire) |
| `GET` / `PUT` | `/api/v1/admin/settings` | `super_admin` | Paramètres globaux plateforme (maintenance, règles de règlement, tolérance slippage) |
| `GET` | `/api/v1/admin/audit-logs` | `admin` (`super_admin` complet) | Consultation immuable et filtrable du journal d'audit sécurité & métier |
| `CRUD` | `/api/v1/admin/content-pages` | `admin` | Gestion des pages légales (CGU, confidentialité, avertissement 100 % virtuel, FAQ) |

---

## 10. Références croisées

- [Conventions API REST](./conventions-api.md)
- [Catalogue des codes d'erreur](./erreurs-api.md)
- [Spécification OpenAPI 3.1](./openapi.md)
- [Matrice RBAC et permissions](../security/gestion-permissions.md)
