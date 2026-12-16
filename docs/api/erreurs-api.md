# Catalogue des Erreurs API — BETLAB

> **Périmètre** : Spécification du contrat d'erreur standardisé de l'API `/api/v1/`, de l'ensemble des codes métier lisibles par machine (`SCREAMING_SNAKE_CASE`), de leur correspondance HTTP et des règles d'internationalisation (`fr` / `en`).

---

## 1. Enveloppe d'erreur standardisée

Toute réponse HTTP `4xx` ou `5xx` (hors anomalies proxy/infrastructure) retourne systématiquement l'enveloppe JSON suivante :

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Les données soumises sont invalides.",
    "details": {
      "stake": [
        "La mise virtuelle doit être supérieure ou égale à 1.00."
      ],
      "selections": [
        "Un ticket doit contenir au moins une sélection valide."
      ]
    },
    "request_id": "req_01J9X9A1B2C3D4E5F6G7H8J9"
  }
}
```

### Règles de contrat d'erreur

- **RG-ERR-001 (Stabilité des codes)** : `error.code` est un identifiant contractuel immuable en anglais `SCREAMING_SNAKE_CASE`. Les clients React et Flutter doivent brancher leur logique UX (affichage de modale d'upgrade, rafraîchissement des cotes, gestion de conflit offline) sur `error.code`, jamais sur le texte de `error.message`.
- **RG-ERR-002 (Localisation de `error.message`)** : Le champ `error.message` est traduit selon la locale résolue (`Accept-Language` > préférence utilisateur > `fr`).
- **RG-ERR-003 (Zéro fuite technique)** : En environnement `staging` et `production`, aucune trace d'exception PHP, requête SQL, nom de table interne ou secret n'est jamais exposé dans `message` ou `details`.
- **RG-ERR-004 (`details` structuré)** : Pour `VALIDATION_ERROR`, `details` mappe chaque champ fautif à un tableau de messages localisés. Pour les erreurs métier (`INSUFFICIENT_BALANCE`, `QUOTA_BACKTESTS_EXCEEDED`, `ODDS_CHANGED`), `details` fournit des métadonnées exploitables par l'interface (soldes exacts, quota utilisé/max, nouvelles cotes).

---

## 2. Catalogue complet des codes d'erreur

### 2.1 Authentification (`AUTH_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` / Action client |
| :--- | :---: | :--- | :--- |
| `AUTH_UNAUTHENTICATED` | `401` | Session absente/expirée ou Bearer token manquant | Rediriger vers la connexion |
| `AUTH_INVALID_CREDENTIALS` | `401` | E-mail ou mot de passe incorrect | Afficher message générique sans révéler si l'e-mail existe |
| `AUTH_TOKEN_EXPIRED` | `401` | Personal Access Token mobile expiré | Tenter refresh ou reconnecter l'utilisateur |
| `AUTH_TOKEN_REVOKED` | `401` | Token explicitement révoqué (`logout-all`, changement mot de passe) | Purger `flutter_secure_storage` et reconnecter |
| `AUTH_DEVICE_REVOKED` | `401` | Appareil supprimé ou discordance `X-Device-UUID` | Purger cache sensible local et demander ré-association |
| `AUTH_ACCOUNT_LOCKED` | `423` | Verrouillage temporaire après échecs de connexion répétés | `{ "unlock_at": "2026-05-14T15:45:00Z" }` |
| `AUTH_ACCOUNT_SUSPENDED` | `403` | Compte suspendu par un administrateur | Afficher lien support |
| `AUTH_EMAIL_NOT_VERIFIED` | `403` | Adresse e-mail non confirmée pour une action protégée | Proposer le bouton « Renvoyer l'e-mail de vérification » |
| `AUTH_CSRF_MISMATCH` | `419` / `403` | Jeton CSRF absent ou expiré (Web SPA) | Rappeler `GET /sanctum/csrf-cookie` puis rejouer |
| `AUTH_RESET_TOKEN_INVALID` | `400` | Jeton de réinitialisation expiré ou déjà consommé | Inviter à relancer une demande |

### 2.2 Permissions & Isolation (`PERMISSION_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` / Action client |
| :--- | :---: | :--- | :--- |
| `PERMISSION_DENIED` | `403` | Rôle RBAC ou permission granulaire insuffisante | Bloquer l'action dans l'UI |
| `PERMISSION_OWNERSHIP_VIOLATION` | `403` | Tentative d'accès/mutation d'une ressource appartenant à un autre utilisateur | Journalisé comme alerte sécurité potentielle (IDOR) |
| `PERMISSION_PLAN_FEATURE_REQUIRED` | `403` | Fonctionnalité réservée à un palier d'abonnement supérieur | `{ "feature": "walk_forward_enabled", "current_plan": "starter", "required_plan": "pro" }` |
| `PERMISSION_SUPER_ADMIN_ONLY` | `403` | Action réservée exclusivement au rôle `super_admin` | Bloquer en back-office |

### 2.3 Quotas d'abonnement (`QUOTA_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` |
| :--- | :---: | :--- | :--- |
| `QUOTA_PORTFOLIOS_EXCEEDED` | `422` | Nombre maximal de portefeuilles virtuels atteint pour le plan | `{ "used": 2, "limit": 2, "plan_code": "free" }` |
| `QUOTA_STRATEGIES_EXCEEDED` | `422` | Nombre maximal de stratégies actives atteint | `{ "used": 5, "limit": 5, "plan_code": "starter" }` |
| `QUOTA_BACKTESTS_EXCEEDED` | `422` | Quota mensuel de backtests consommé | `{ "used": 20, "limit": 20, "resets_at": "2026-06-01T00:00:00Z" }` |
| `QUOTA_HISTORICAL_DEPTH_EXCEEDED` | `422` | Période de backtest excédant la profondeur historique du plan | `{ "requested_years": 5, "max_years": 1 }` |
| `QUOTA_CONCURRENT_BACKTESTS` | `429` | Trop de backtests en exécution simultanée pour cet utilisateur | `{ "running": 2, "max_concurrent": 2 }` |

### 2.4 Bankroll & Ledger Virtuel (`BANKROLL_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` |
| :--- | :---: | :--- | :--- |
| `INSUFFICIENT_BALANCE` | `422` | Solde virtuel disponible insuffisant pour verrouiller la mise | `{ "available_balance": "15.00", "requested_stake": "25.00" }` |
| `BANKROLL_PORTFOLIO_LOCKED` | `409` | Conflit de verrouillage concurrent (`SELECT ... FOR UPDATE`) non résolu | Réessayer après backoff court |
| `BANKROLL_PORTFOLIO_HAS_OPEN_TICKETS` | `409` | Impossible d'archiver un portefeuille ayant des tickets `open` | `{ "open_tickets_count": 3 }` |
| `BANKROLL_DEFAULT_PORTFOLIO_IMMUTABLE` | `409` | Impossible de supprimer l'unique portefeuille actif | Créer un autre portefeuille par défaut d'abord |
| `BANKROLL_STOP_LOSS_TRIGGERED` | `422` | Mise refusée car le seuil de stop-loss virtuel configuré par l'utilisateur est atteint | `{ "daily_loss": "100.00", "stop_loss_limit": "100.00" }` |
| `BANKROLL_RECONCILIATION_MISMATCH` | `409` | Divergence détectée entre le ledger et le solde matérialisé (alerte critique Ops) | `{ "ledger_sum": "1000.00", "materialized": "999.00" }` |

### 2.5 Simulation & Règlement de Tickets (`TICKET_*` et `ODDS_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` |
| :--- | :---: | :--- | :--- |
| `TICKET_INVALID_STATE` | `409` | Transition d'état interdite (ex. modifier un ticket déjà `open` ou `settled`) | `{ "current_status": "open", "expected_status": "draft" }` |
| `TICKET_EMPTY_SELECTIONS` | `422` | Validation impossible sans aucune sélection | `{}` |
| `TICKET_DUPLICATE_MATCH_IN_ACCUMULATOR` | `422` | Deux sélections corrélées sur le même match dans un combiné | `{ "match_id": "..." }` |
| `TICKET_MATCH_ALREADY_STARTED` | `409` | Au moins un match du ticket a dépassé `kickoff_at` (règle stricte pré-match) | `{ "match_id": "...", "kickoff_at": "2026-05-14T15:00:00Z" }` |
| `TICKET_CANCEL_WINDOW_CLOSED` | `409` | Annulation impossible après le début du premier événement ou hors délai autorisé | `{ "first_kickoff_at": "..." }` |
| `TICKET_STAKE_OUT_OF_BOUNDS` | `422` | Mise inférieure au minimum (`1.00`) ou supérieure au plafond de sécurité | `{ "min_stake": "1.00", "max_stake": "100000.00" }` |
| `ODDS_SNAPSHOT_NOT_FOUND` | `404` | Snapshot de cote inexistant ou non rattaché au match/marché | `{ "odds_snapshot_id": "..." }` |
| `ODDS_CHANGED` | `409` | La cote officielle a varié depuis l'affichage client et `accept_odds_movement=false` | `{ "expected_total_odds": "3.0525", "current_total_odds": "2.9100" }` |
| `ODDS_MARKET_SUSPENDED` | `409` | Marché momentanément suspendu par le fournisseur de données | `{ "match_id": "...", "market_code": "1X2" }` |

### 2.6 Stratégies & Backtesting (`BACKTEST_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` |
| :--- | :---: | :--- | :--- |
| `BACKTEST_INVALID_CONDITION_SCHEMA` | `422` | Opérateur, indicateur ou type inconnu dans le JSON de stratégie | `{ "path": "conditions.rules[1].field", "value": "eval()" }` |
| `BACKTEST_UNSAFE_EXPRESSION_REJECTED` | `422` | Tentative d'injection de code ou expression non déclarative rejetée | `{}` |
| `BACKTEST_INSUFFICIENT_HISTORICAL_DATA` | `422` | Nombre de matchs historiques insuffisant sur la période / les filtres demandés | `{ "matched_events": 4, "minimum_required": 30 }` |
| `BACKTEST_INVALID_WALK_FORWARD_WINDOW` | `422` | Fenêtres `train_months` + `test_months` supérieures à la plage `[date_from, date_to]` | `{ "available_months": 10, "required_months": 15 }` |
| `BACKTEST_NOT_CANCELLABLE` | `409` | Le backtest est déjà `completed`, `failed` ou `cancelled` | `{ "status": "completed" }` |
| `BACKTEST_EXPORT_NOT_READY` | `409` | L'export demandé nécessite un backtest en statut `completed` | `{ "status": "running" }` |

### 2.7 Synchronisation Mobile Offline (`SYNC_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` |
| :--- | :---: | :--- | :--- |
| `SYNC_DEVICE_HEADER_MISSING` | `400` | En-tête `X-Device-UUID` absent sur `/api/v1/sync*` | `{}` |
| `SYNC_BATCH_TOO_LARGE` | `422` | Lot dépassant la taille maximale autorisée (100 mutations par appel) | `{ "count": 145, "max": 100 }` |
| `KICKOFF_PASSED_BEFORE_SYNC` | `409` | Mutation offline de validation ticket reçue après le coup d'envoi du match | `{ "match_id": "...", "kickoff_at": "...", "received_at": "..." }` |
| `SYNC_CONFLICT_VERSION_MISMATCH` | `409` | Conflit d'édition sur une stratégie ou préférence modifiée plus récemment côté serveur | `{ "server_updated_at": "...", "client_base_version": 2 }` |
| `SYNC_CURSOR_EXPIRED` | `410` | Curseur delta trop ancien ; resynchronisation complète requise | `{ "requires_full_resync": true }` |

### 2.8 Abonnements & Paiements SaaS (`SUBSCRIPTION_*`)

| Code d'erreur | HTTP | Description | Exemple de `details` |
| :--- | :---: | :--- | :--- |
| `SUBSCRIPTION_ALREADY_ACTIVE` | `409` | L'utilisateur dispose déjà d'un abonnement payant actif sur ce plan | Utiliser `/subscriptions/change-plan` |
| `SUBSCRIPTION_COUPON_INVALID` | `422` | Code promo inexistant, expiré, épuisé ou non applicable à ce plan | `{ "coupon_code": "SPRING26", "reason": "expired" }` |
| `SUBSCRIPTION_PAYMENT_PROVIDER_ERROR` | `502` | Erreur temporaire de la passerelle de paiement (`PaymentGatewayInterface`) | Réessayer ultérieurement |
| `SUBSCRIPTION_WEBHOOK_INVALID_SIGNATURE` | `401` | Signature HMAC invalide sur `/webhooks/payments/{provider}` | Requête rejetée et journalisée |
| `SUBSCRIPTION_DOWNGRADE_QUOTA_CONFLICT` | `409` | Le nombre de portefeuilles/stratégies actifs dépasse le plan cible (avertissement explicite requis) | `{ "active_portfolios": 6, "target_limit": 2 }` |

### 2.9 Erreurs transversales (`VALIDATION_*`, `IDEMPOTENCY_*`, `RATE_*`, `SYSTEM_*`)

| Code d'erreur | HTTP | Description |
| :--- | :---: | :--- |
| `VALIDATION_ERROR` | `422` | Erreur de validation des champs d'entrée (FormRequest Laravel) |
| `INVALID_FILTER` / `INVALID_SORT` | `400` | Paramètre `filter[...]` ou `sort` non présent dans la liste blanche |
| `IDEMPOTENCY_KEY_MISSING_OR_INVALID` | `400` | En-tête `Idempotency-Key` absent ou non conforme UUID v4 |
| `IDEMPOTENCY_CONFLICT` | `409` | Même `Idempotency-Key` réutilisée avec un corps de requête différent |
| `IDEMPOTENCY_IN_PROGRESS` | `409` | Requête initiale portant cette `Idempotency-Key` encore en cours de traitement |
| `RATE_LIMITED` | `429` | Seuil de rate limiting atteint (voir en-tête `Retry-After`) |
| `RESOURCE_NOT_FOUND` | `404` | Ressource introuvable ou inaccessible |
| `SYSTEM_MAINTENANCE` | `503` | Plateforme temporairement en maintenance planifiée |
| `INTERNAL_SERVER_ERROR` | `500` | Erreur interne inattendue tracée via `request_id` |

---

## 3. Stratégie d'internationalisation des messages (`fr` / `en`)

Les messages sont stockés dans `lang/fr/api_errors.php` et `lang/en/api_errors.php` avec interpolation typée :

```php
// lang/fr/api_errors.php
return [
    'INSUFFICIENT_BALANCE' => 'Le solde virtuel disponible (:available :currency) est insuffisant pour la mise demandée (:stake :currency).',
    'KICKOFF_PASSED_BEFORE_SYNC' => 'Le match a déjà débuté avant la réception de votre synchronisation hors ligne.',
    'QUOTA_BACKTESTS_EXCEEDED' => 'Vous avez atteint votre limite mensuelle de :limit backtests pour le plan :plan.',
];

// lang/en/api_errors.php
return [
    'INSUFFICIENT_BALANCE' => 'Available virtual balance (:available :currency) is insufficient for the requested stake (:stake :currency).',
    'KICKOFF_PASSED_BEFORE_SYNC' => 'The match kicked off before your offline synchronization was received.',
    'QUOTA_BACKTESTS_EXCEEDED' => 'You have reached your monthly limit of :limit backtests on the :plan plan.',
];
```

---

## 4. Références croisées

- [Conventions API REST](./conventions-api.md)
- [Catalogue des endpoints](./endpoints.md)
- [Workflow de synchronisation mobile](../workflows/synchronisation-mobile.md)
