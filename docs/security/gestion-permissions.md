# Gestion des Permissions (RBAC) & Contrôle des Abonnements — BETLAB

> **Périmètre** : Ce document définit la séparation stricte entre le **contrôle d'accès par rôles (RBAC)**, l'**isolation des ressources par propriétaire (Laravel Policies)** et l'**application des droits/quotas d'abonnement (Subscription Enforcement)** pilotés en base de données.

---

## 1. Architecture en 3 couches d'autorisation

Pour prévenir toute dérive de droits ou contournement de tarification, chaque requête API protégée traverse trois barrières serveur indépendantes :

```mermaid
flowchart LR
    Req["Requete API /api/v1/..."] --> L1["Couche 1 : Authentification Sanctum + Compte actif"]
    L1 --> L2["Couche 2 : RBAC Role & Permission (domain.action)"]
    L2 --> L3["Couche 3 : Laravel Policy (Isolation Ownership / Anti-IDOR)"]
    L3 --> L4["Couche 4 : EnsurePlanFeature & EnsurePlanQuota (plans + plan_features)"]
    L4 --> Ctrl["Execution Controleur & Service Metier"]
```

- **RG-PERM-001 (Séparation RBAC vs Abonnement)** : Un rôle RBAC (`visitor`, `user`, `admin`, `super_admin`) détermine *qui* a le droit d'opérer sur la plateforme. Un palier d'abonnement (`free`, `starter`, `pro`, `premium`) détermine *quelles fonctionnalités analytiques et quels quotas* sont ouverts à un `user`. Un administrateur ne doit jamais utiliser le rôle RBAC pour contourner la logique tarifaire d'un client, et un abonnement ne confère jamais de privilège d'administration.
- **RG-PERM-002 (Pilotage 100 % base de données)** : Aucune limite numérique (ex. `max_portfolios`, `max_backtests_per_month`, `historical_depth_years`) ni drapeau de fonctionnalité (`walk_forward_enabled`) n'est codé en dur dans le code PHP, React ou Flutter. Toute vérification lit la table `plans` et `plan_features` (mise en cache Redis avec invalidation immédiate lors d'une modification admin).

---

## 2. Rôles RBAC et catalogue des permissions (`domain.action`)

### 2.1 Les 4 rôles canoniques

| Rôle | Description |
| :--- | :--- |
| `visitor` | Utilisateur non authentifié ; accès lecture seule au catalogue public, aux plans et aux pages légales |
| `user` | Utilisateur inscrit ; accès complet à son espace personnel virtuel selon son plan d'abonnement |
| `admin` | Opérateur back-office ; modération utilisateurs, référentiel sportif, suivi abonnements, re-règlement audité |
| `super_admin` | Administrateur système souverain ; gestion des rôles/permissions, comptes `admin`, fournisseurs/secrets et paramètres globaux |

### 2.2 Matrice complète Rôles × Permissions (`domain.action`)

| Domaine | Permission (`domain.action`) | `visitor` | `user` | `admin` | `super_admin` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Sports** | `sports.read` | Oui | Oui | Oui | Oui |
| **Sports** | `sports.manage` | Non | Non | Oui | Oui |
| **Bankroll** | `portfolios.manage` (propres ressources) | Non | Oui | Oui (propres) | Oui (propres) |
| **Bankroll** | `portfolios.audit_read` (lecture support) | Non | Non | Oui | Oui |
| **Simulation** | `tickets.simulate` (propres ressources) | Non | Oui | Oui (propres) | Oui (propres) |
| **Simulation** | `tickets.resettle` (re-règlement audité) | Non | Non | Oui | Oui |
| **Stratégies** | `strategies.manage` (propres ressources) | Non | Oui | Oui (propres) | Oui (propres) |
| **Backtesting** | `backtests.run` (propres ressources) | Non | Oui | Oui (propres) | Oui (propres) |
| **Challenges** | `challenges.read` | Oui | Oui | Oui | Oui |
| **Challenges** | `challenges.participate` | Non | Oui | Non | Non |
| **Challenges** | `challenges.manage` | Non | Non | Oui | Oui |
| **Sync** | `sync.execute` (propres appareils) | Non | Oui | Oui (propres) | Oui (propres) |
| **Billing** | `subscriptions.self_manage` | Non | Oui | Oui (propres) | Oui (propres) |
| **Billing** | `subscriptions.admin_manage` | Non | Non | Oui | Oui |
| **Billing** | `plans.read_public` | Oui | Oui | Oui | Oui |
| **Billing** | `plans.features_manage` | Non | Non | Oui | Oui |
| **Billing** | `plans.pricing_manage` | Non | Non | Non | Oui |
| **Users** | `users.admin_read` | Non | Non | Oui | Oui |
| **Users** | `users.suspend` | Non | Non | Oui | Oui |
| **Users** | `users.impersonate_readonly` | Non | Non | Non | Oui |
| **Providers** | `providers.trigger_sync` | Non | Non | Oui | Oui |
| **Providers** | `providers.credentials_manage` | Non | Non | Non | Oui |
| **Governance** | `roles.manage` | Non | Non | Non | Oui |
| **Governance** | `admins.manage` | Non | Non | Non | Oui |
| **Governance** | `settings.global_manage` | Non | Non | Non | Oui |
| **Governance** | `audit_logs.read` | Non | Non | Partiel (métier) | Complet (sécurité + système) |
| **Content** | `content_pages.manage` | Non | Non | Oui | Oui |

---

## 3. Isolation stricte par utilisateur (Laravel Policies — Anti-IDOR)

Chaque ressource appartenant à un utilisateur (`Portfolio`, `VirtualTicket`, `Strategy`, `Backtest`, `UserDevice`, `Notification`, `Invoice`) dispose d'une **Laravel Policy** enregistrée et appliquée systématiquement dans les contrôleurs (`$this->authorize('view', $portfolio)`).

### Règle d'or anti-IDOR

```php
// Exemple canonique : PortfolioPolicy
public function view(User $user, Portfolio $portfolio): Response
{
    return $portfolio->user_id === $user->id
        ? Response::allow()
        : Response::denyWithStatus(403, 'PERMISSION_OWNERSHIP_VIOLATION');
}
```

- **RG-PERM-003 (Requêtes scopées)** : Toutes les collections (`GET /portfolios`, `GET /tickets`, `GET /strategies`, `GET /backtests`, `GET /devices`, `GET /invoices`) filtrent obligatoirement à la racine par `where('user_id', $request->user()->id)`.
- **RG-PERM-004 (Validation des clés étrangères croisées)** : Lorsqu'un utilisateur crée un ticket (`POST /tickets`) ou lance un backtest (`POST /backtests`), le backend vérifie explicitement que le `portfolio_id` ou le `strategy_id` fourni appartient bien à l'utilisateur authentifié (prévention des injections de références croisées).
- **RG-PERM-005 (Synchronisation mobile isolée)** : Toute mutation contenue dans `POST /api/v1/sync` est exécutée dans le contexte exclusif de l'utilisateur authentifié ; tout champ `user_id` éventuellement injecté dans le payload client est ignoré.

---

## 4. Architecture des Middlewares d'Abonnement (`EnsurePlanFeature` & `EnsurePlanQuota`)

### 4.1 Modèle piloté par `plans` et `plan_features`

| Clé `feature_key` | Type | `free` | `starter` | `pro` | `premium` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `max_portfolios` | integer | `1` | `3` | `10` | `50` |
| `max_strategies` | integer | `2` | `10` | `25` | `100` |
| `max_backtests_per_month` | integer | `5` | `50` | `200` | `1000` |
| `max_concurrent_backtests` | integer | `1` | `1` | `2` | `5` |
| `historical_depth_years` | integer | `1` | `3` | `5` | `10` |
| `walk_forward_enabled` | boolean | `false` | `false` | `true` | `true` |
| `monte_carlo_enabled` | boolean | `false` | `false` | `true` | `true` |
| `strategy_comparison` | boolean | `false` | `true` | `true` | `true` |
| `export_csv_pdf` | boolean | `false` | `true` | `true` | `true` |
| `advanced_match_stats` | boolean | `false` | `true` | `true` | `true` |
| `api_rate_limit_per_minute` | integer | `60` | `120` | `240` | `600` |

> *Note : Les valeurs ci-dessus constituent le jeu de démarrage (seeder) ; elles sont entièrement modifiables en base par un `super_admin` sans déploiement applicatif.*

### 4.2 Fonctionnement des Middlewares

- **`EnsurePlanFeature:{feature_key}`** :
  - Résout l'abonnement actif de l'utilisateur (repli automatique sur le plan `free` si expiré ou inexistant ; maintien pendant période de grâce configurée si `past_due`).
  - Vérifie le drapeau booléen dans `plan_features`.
  - Si absent ou `false` -> retourne `403 Forbidden` avec `error.code = "PERMISSION_PLAN_FEATURE_REQUIRED"` et le palier minimal requis dans `details`.

- **`EnsurePlanQuota:{quota_key}`** :
  - Calcule l'usage réel atomiquement (ex. nombre de portefeuilles actifs, ou compteur mensuel de backtests dans le cycle courant).
  - Pour éviter les *race conditions* (double clic lançant deux backtests simultanés), la vérification de quota lors de la création s'effectue sous verrou atomique Redis/DB.
  - Si `usage >= limit` -> retourne `422 Unprocessable Entity` avec `error.code = "QUOTA_*_EXCEEDED"` et `{ used, limit, plan_code, resets_at }`.

---

## 5. Protections contre l'escalade de privilèges en Back-Office

1. **Cloisonnement `admin` vs `super_admin`** :
   - Un `admin` ne peut **jamais** créer un autre `admin`, modifier son propre rôle, modifier `roles`/`permissions`, accéder aux clés API des fournisseurs (`providers.credentials_manage`) ni éditer `settings.global_manage`.
   - Toute tentative retourne `403 PERMISSION_SUPER_ADMIN_ONLY` et déclenche une alerte dans `audit_logs`.
2. **Protection du dernier `super_admin`** : Le système interdit la révocation ou la suspension du dernier compte `super_admin` actif afin d'éviter un verrouillage irréversible de la plateforme.
3. **Impersonation strictement lecture seule** : Si le support `super_admin` active une session d'inspection support, un middleware dédié bloque toute requête HTTP non-`GET` (`POST`, `PUT`, `PATCH`, `DELETE`) et inscrit le début et la fin de la session dans `audit_logs`.
4. **Motif obligatoire sur actions sensibles** : Les opérations `users.suspend`, `tickets.resettle` et `subscriptions.admin_manage` exigent un champ `reason` (min. 10 caractères) persisté dans `audit_logs`.

---

## 6. Références croisées

- [Politique de sécurité applicative](./politique-securite.md)
- [Gestion des sessions et appareils](./gestion-sessions.md)
- [Catalogue des endpoints](../api/endpoints.md)
- [Codes d'erreur `PERMISSION_*` et `QUOTA_*`](../api/erreurs-api.md)
