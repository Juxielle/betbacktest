# Conventions API REST — BETLAB (`/api/v1/`)

> **Périmètre** : Ce document définit les normes contractuelles impératives de l'API REST de la plateforme SaaS **BETLAB** (backtesting quantitatif et simulation virtuelle de paris sportifs — **zéro argent réel**). Tous les endpoints consommés par le Web SPA React, l'application mobile Flutter (Offline-First) et les clients intégrateurs doivent respecter strictement ces conventions.

---

## 1. Principes d'architecture et versionnage

### 1.1 URL de base et versionnage strict

Toutes les routes applicatives sont exposées sous le préfixe strictement versionné `/api/v1/` :

| Environnement | URL de base |
| :--- | :--- |
| Production | `https://api.betlab.app/api/v1` |
| Staging / Préproduction | `https://staging-api.betlab.app/api/v1` |
| Développement local | `http://betbacktest.test/api/v1` |

- **RG-API-001 (Versionnage majeur dans l'URI)** : Toute rupture de compatibilité ascendante (*breaking change* : suppression de champ, changement de type, renommage d'URI ou modification sémantique de code métier) impose l'incrémentation vers `/api/v2/`.
- **RG-API-002 (Évolutions non cassantes)** : L'ajout d'un champ optionnel dans une réponse JSON ou d'un filtre optionnel en requête reste dans `v1`. Les clients (React, Flutter) doivent ignorer les propriétés JSON inconnues.
- **RG-API-003 (Dépréciation)** : Tout endpoint déprécié retourne les en-têtes standards `Deprecation: true`, `Sunset: <HTTP-date>` et `Link: <https://docs.betlab.app/api/migration>; rel="sunset"`.

### 1.2 Format de négociation de contenu

L'API est exclusivement JSON (UTF-8) :

- **Requête obligatoire** : `Accept: application/json` et, pour toute requête avec corps (`POST`, `PUT`, `PATCH`), `Content-Type: application/json`.
- **Rejet systématique** : Toute requête envoyant un `Content-Type` non supporté (hors téléversement multipart explicitement documenté) reçoit `415 Unsupported Media Type`.
- **Convention de nommage des clés JSON** : `snake_case` intégral (ex. `initial_capital`, `odds_snapshot_id`, `kickoff_at`, `data_origin`).
- **Identifiants** : UUID v4 (chaîne de 36 caractères, ex. `"550e8400-e29b-41d4-a716-446655440000"`) pour toutes les ressources exposées afin de prévenir l'énumération séquentielle.

---

## 2. Sémantique des verbes HTTP et codes de statut

### 2.1 Verbes HTTP

| Verbe | Sémantique | Idempotent | Sûr (lecture) | Usage BETLAB |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | Lecture de ressource ou collection | Oui | Oui | Consultation matchs, cotes, portefeuilles, rapports de backtest |
| `POST` | Création ou déclenchement d'action métier | Non (sauf `Idempotency-Key`) | Non | Création ticket, validation ticket, lancement backtest, sync batch |
| `PUT` | Remplacement intégral d'une ressource | Oui | Non | Mise à jour complète d'une configuration système ou stratégie |
| `PATCH` | Mise à jour partielle d'une ressource | Oui | Non | Modification du profil, préférences, renommage d'un portefeuille |
| `DELETE` | Suppression logique (*soft delete*) ou révocation | Oui | Non | Suppression d'un brouillon de ticket, révocation d'un appareil |

### 2.2 Codes de statut HTTP standards

| Code | Signification | Cas d'usage |
| :--- | :--- | :--- |
| `200 OK` | Succès synchrone | Lecture (`GET`), mise à jour (`PATCH`/`PUT`), action métier synchrone (`validate`, `cancel`) |
| `201 Created` | Ressource créée | Création portefeuille, ticket brouillon, stratégie, appareil. Inclut l'en-tête `Location` |
| `202 Accepted` | Traitement asynchrone mis en file | Lancement d'un backtest (`RunBacktestJob`), export CSV/PDF volumineux, synchro provider admin |
| `204 No Content` | Succès sans corps | Déconnexion (`logout`), suppression sans retour utile |
| `400 Bad Request` | Syntaxe JSON invalide ou en-tête requis manquant | JSON malformé, absence d'`Idempotency-Key` sur un endpoint protégé |
| `401 Unauthorized` | Authentification absente, expirée ou révoquée | Session SPA expirée, Bearer token mobile invalide |
| `403 Forbidden` | Authentifié mais non autorisé | Rôle RBAC insuffisant, accès à une ressource d'un autre utilisateur (IDOR bloqué), fonctionnalité non incluse dans le plan |
| `404 Not Found` | Ressource inexistante ou hors périmètre visible | UUID inconnu ou ressource masquée par isolation tenant/utilisateur |
| `409 Conflict` | Conflit d'état ou de concurrence | Ticket déjà validé, `Idempotency-Key` réutilisée avec un payload différent, match déjà commencé |
| `422 Unprocessable Entity` | Erreur de validation de schéma ou règle métier | Solde virtuel insuffisant (`INSUFFICIENT_BALANCE`), quota mensuel dépassé (`QUOTA_BACKTESTS_EXCEEDED`) |
| `429 Too Many Requests` | Limitation de débit atteinte | Rate limiting par IP, utilisateur ou palier d'abonnement dépassé |
| `500 Internal Server Error` | Erreur serveur inattendue | Incident interne journalisé avec `request_id` (aucune stack trace exposée en production) |
| `503 Service Unavailable` | Maintenance ou dépendance critique indisponible | Mode maintenance planifié, indisponibilité temporaire de la file Redis |

---

## 3. Enveloppes de réponse standardisées

Toutes les réponses JSON (hors `204 No Content`) suivent l'une des trois enveloppes canoniques ci-dessous.

### 3.1 Succès — Ressource unique

```json
{
  "data": {
    "id": "9c2e1f40-6d71-4a9b-8e42-1b8d4c3e2a10",
    "name": "Bankroll Ligue 1 - Value",
    "currency": "EUR",
    "initial_capital": "1000.00",
    "current_balance": "1142.50",
    "locked_balance": "50.00",
    "available_balance": "1092.50",
    "is_default": true,
    "created_at": "2026-01-10T09:00:00Z"
  },
  "meta": {
    "request_id": "req_01J9X7K2M4P8Q1R3S5T7V9W0Y2",
    "timestamp": "2026-05-14T14:22:18Z"
  }
}
```

### 3.2 Succès — Collection paginée

```json
{
  "data": [
    {
      "id": "f4a12b30-1122-4c33-9d44-556677889900",
      "home_team": "Paris Saint-Germain",
      "away_team": "Olympique de Marseille",
      "kickoff_at": "2026-05-17T19:00:00Z",
      "status": "scheduled",
      "data_origin": "live_provider"
    }
  ],
  "links": {
    "first": "https://api.betlab.app/api/v1/matches?page=1&per_page=20",
    "last": "https://api.betlab.app/api/v1/matches?page=6&per_page=20",
    "prev": null,
    "next": "https://api.betlab.app/api/v1/matches?page=2&per_page=20"
  },
  "meta": {
    "current_page": 1,
    "per_page": 20,
    "total": 120,
    "last_page": 6,
    "request_id": "req_01J9X7K8Z1B2C3D4E5F6G7H8J9",
    "timestamp": "2026-05-14T14:23:02Z"
  }
}
```

### 3.3 Erreur standardisée

```json
{
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Le solde virtuel disponible (35.00 EUR) est insuffisant pour la mise demandée (50.00 EUR).",
    "details": {
      "portfolio_id": "9c2e1f40-6d71-4a9b-8e42-1b8d4c3e2a10",
      "available_balance": "35.00",
      "requested_stake": "50.00"
    },
    "request_id": "req_01J9X7L0A1B2C3D4E5F6G7H8K0"
  }
}
```

> **RG-API-004 (Traçabilité `X-Request-Id`)** : Chaque requête génère un identifiant unique `request_id` (ou réutilise l'en-tête entrant `X-Request-Id` s'il est valide). Il est renvoyé à la fois dans l'en-tête HTTP `X-Request-Id` et dans le corps JSON (`meta.request_id` ou `error.request_id`) ainsi que dans tous les journaux structurés backend.

---

## 4. Précision décimale, dates UTC et origine des données

### 4.1 Représentation exacte des montants virtuels et des cotes (Zéro `FLOAT`)

Pour éliminer totalement les erreurs d'arrondi IEEE-754 (ex. `0.1 + 0.2 = 0.30000000000000004`) entre PostgreSQL/MySQL, PHP, JavaScript (React) et Dart (Flutter) :

- **RG-API-005 (Chaînes décimales exactes)** : Tous les montants monétaires virtuels (capital, solde, mise, gain potentiel, profit net, transactions de ledger) et toutes les cotes/multiplicateurs sont transmis en **chaînes décimales normalisées** :
  - **Montants virtuels (`DECIMAL(15,2)`)** : exactement 2 décimales avec séparateur point (ex. `"1000.00"`, `"-25.50"`, `"0.00"`).
  - **Cotes et multiplicateurs (`DECIMAL(10,4)`)** : exactement 4 décimales (ex. `"1.8500"`, `"3.4250"`).
- **RG-API-006 (Calculs serveur exacts)** : Le backend exécute tous les calculs financiers et de cotes combinées avec **BCMath** ou `brick/math` (arrondi bancaire `HALF_EVEN` ou `HALF_UP` documenté par règle métier), jamais en `float` natif.
- **KPI analytiques** : Les taux et indicateurs statistiques (ROI %, Yield %, Winrate %, Max Drawdown %, Sharpe Ratio) peuvent être sérialisés en chaînes décimales à 2 ou 4 décimales (ex. `"12.45"`, `"-8.30"`) afin de garantir un affichage strictement identique entre le Web SPA, Flutter et les exports PDF/CSV.
- **Avertissement virtuel** : La devise affichée (ex. `EUR`, `USD`, `XAF`) représente exclusivement une **unité de compte virtuelle** de simulation ; aucun flux financier réel n'est jamais associé aux portefeuilles.

### 4.2 Dates et fuseaux horaires

- **RG-API-007 (UTC absolu)** : Toutes les dates/heures stockées et échangées par l'API sont au format **ISO-8601 UTC** avec suffixe `Z` : `YYYY-MM-DDTHH:MM:SSZ` (ex. `"2026-05-17T19:00:00Z"`).
- Les dates calendaires pures (sans heure, ex. bornes de période de backtest) utilisent `YYYY-MM-DD` (ex. `"2025-08-01"`).
- La conversion vers le fuseau horaire local de l'utilisateur (`preferences.timezone`, ex. `Africa/Libreville`, `Europe/Paris`) s'effectue uniquement au niveau de la couche de présentation (React / Flutter).

### 4.3 Transparence de l'origine des données (`data_origin`)

Toute ressource liée aux matchs, statistiques historiques ou cotes expose explicitement l'énumération `data_origin` :

| Valeur `data_origin` | Signification |
| :--- | :--- |
| `live_provider` | Données issues d'un fournisseur sportif officiel configuré et vérifié |
| `verified_historical` | Jeu de données historiques consolidé et audité pour le backtesting |
| `synthetic_dev` | Données synthétiques générées pour les tests, démonstrations ou environnements sandbox |
| `manual_admin` | Donnée saisie ou corrigée manuellement par un administrateur (journalisée dans `audit_logs`) |

---

## 5. Pagination, filtrage, tri et chargement sélectif

### 5.1 Pagination

- **Pagination par page (défaut)** : `page` (défaut `1`) et `per_page` (défaut `20`, maximum `100`).
- **Pagination par curseur (collections volumineuses / flux mobile)** : Supportée via `cursor=<opaque_token>&per_page=50` sur les flux haute volumétrie (`/api/v1/portfolios/{id}/transactions`, `/api/v1/backtests/{id}/bets`, `/api/v1/sync/pull`).

### 5.2 Filtrage (`filter[...]`)

Le filtrage suit la convention `filter[champ]=valeur` (compatible Spatie Query Builder) :

- Égalité simple : `?filter[status]=scheduled&filter[sport_id]=<uuid>`
- Liste (OU logique) : `?filter[status]=won,lost,void`
- Plages temporelles ou numériques : `?filter[kickoff_from]=2026-05-01T00:00:00Z&filter[kickoff_to]=2026-05-31T23:59:59Z`
- Recherche textuelle : `?filter[search]=Arsenal`

> **RG-API-008 (Liste blanche des filtres)** : Seuls les filtres explicitement autorisés par endpoint sont acceptés. Tout paramètre `filter[...]` inconnu renvoie `400 Bad Request` (`INVALID_FILTER`).

### 5.3 Tri (`sort`)

Le paramètre `sort` accepte une liste de champs séparés par des virgules. Le préfixe `-` indique un ordre décroissant :

- Exemple : `?sort=-kickoff_at,competition_name` (date de coup d'envoi décroissante puis nom de compétition croissant).
- Liste blanche stricte par endpoint ; tout champ non autorisé renvoie `400 Bad Request` (`INVALID_SORT`).

### 5.4 Inclusions et champs partiels (`include` / `fields`)

- **Inclusions contrôlées** : `?include=competition,home_team,away_team,latest_odds` (profondeur maximale de 2 niveaux, chargement optimisé par *eager loading* pour prévenir les requêtes N+1).
- **Champs clairsemés (optionnel sur les endpoints catalogue)** : `?fields[matches]=id,kickoff_at,status,home_team_id,away_team_id` afin de réduire la bande passante mobile.

---

## 6. Localisation (`Accept-Language`)

- Langues supportées au lancement : `fr` (défaut), `en`. Extensible via fichiers de traduction Laravel.
- Résolution de la locale par ordre de priorité :
  1. En-tête HTTP `Accept-Language` (ex. `Accept-Language: fr-GA,fr;q=0.9,en;q=0.8`).
  2. Préférence persistée de l'utilisateur authentifié (`user_preferences.locale`).
  3. Locale par défaut de la plateforme (`fr`).
- L'en-tête `Content-Language: fr` est retourné dans chaque réponse.
- Les codes d'erreur métier (`error.code`) sont toujours en anglais `SCREAMING_SNAKE_CASE` immuable ; seul `error.message` est localisé.

---

## 7. Idempotence des mutations critiques

### 7.1 Endpoints exigeant `Idempotency-Key`

Pour empêcher toute double exécution (double débit virtuel, double lancement de backtest, double synchronisation mobile en cas de reconnexion réseau), l'en-tête `Idempotency-Key: <uuid-v4>` est **obligatoire** sur :

1. `POST /api/v1/tickets/{id}/validate`
2. `POST /api/v1/portfolios`
3. `POST /api/v1/backtests`
4. `POST /api/v1/subscriptions`
5. `POST /api/v1/sync`

### 7.2 Comportement du middleware d'idempotence

```mermaid
flowchart TD
    A["Requete POST avec Idempotency-Key"] --> B{"Cle presente et UUID v4 valide ?"}
    B -- "Non" --> C["400 IDEMPOTENCY_KEY_MISSING_OR_INVALID"]
    B -- "Oui" --> D["Calcul SHA-256 du corps + user_id + URI"]
    D --> E{"Cle existante dans idempotency_keys (TTL 24h) ?"}
    E -- "Non" --> F["Verrou Redis atomique sur la cle"]
    F --> G["Execution transactionnelle du controleur"]
    G --> H["Persistance statut + reponse JSON (TTL 24h)"]
    H --> I["Retour reponse + X-Idempotency-Replayed: false"]
    E -- "Oui" --> J{"Hash requete identique ?"}
    J -- "Non" --> K["409 IDEMPOTENCY_CONFLICT"]
    J -- "Oui" --> L{"Requete initiale en cours ?"}
    L -- "Oui" --> M["409 IDEMPOTENCY_IN_PROGRESS"]
    L -- "Non" --> N["Retour reponse mise en cache + X-Idempotency-Replayed: true"]
```

- **RG-API-009 (Scope de la clé)** : L'unicité est indexée sur `(user_id, endpoint_signature, idempotency_key)` avec rétention minimale de **24 heures** (7 jours pour `POST /api/v1/sync`).
- **RG-API-010 (Exclusion des erreurs 5xx)** : Si le traitement initial échoue avec une erreur serveur `5xx`, la clé est libérée afin de permettre au client de réessayer en toute sécurité.

---

## 8. Limitation de débit (Rate Limiting)

Chaque réponse inclut les en-têtes standards de quota de requêtes :

```http
X-RateLimit-Limit: 120
X-RateLimit-Remaining: 114
X-RateLimit-Reset: 1778769060
```

En cas de dépassement (`429 Too Many Requests`), l'en-tête `Retry-After: <secondes>` est ajouté.

| Catégorie d'endpoints | Clé de limitation | Limite par défaut |
| :--- | :--- | :--- |
| Authentification (`/auth/login`, `/auth/register`, `/auth/password/*`) | IP + email normalisé | 5 req / min (burst strict) |
| Lecture publique / catalogue (`visitor`) | IP | 60 req / min |
| API authentifiée — palier `free` | `user_id` | 60 req / min |
| API authentifiée — palier `starter` | `user_id` | 120 req / min |
| API authentifiée — palier `pro` | `user_id` | 240 req / min |
| API authentifiée — palier `premium` | `user_id` | 600 req / min |
| Lancement de backtests (`POST /backtests`) | `user_id` | 10 req / min (+ quota mensuel du plan) |
| Synchronisation mobile (`POST /sync`) | `user_id` + `device_uuid` | 30 req / min |
| Administration (`/api/v1/admin/*`) | `admin_user_id` | 300 req / min |
| Webhooks paiement (`/webhooks/payments/*`) | IP fournisseur + signature HMAC | 600 req / min |

---

## 9. Références croisées

- [Authentification dual-mode Sanctum](./authentification.md)
- [Catalogue exhaustif des endpoints](./endpoints.md)
- [Catalogue des codes d'erreur](./erreurs-api.md)
- [Spécification OpenAPI 3.1](./openapi.md)
- [Politique de sécurité et rate limiting](../security/politique-securite.md)
