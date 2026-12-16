# Authentification API — BETLAB (Laravel Sanctum Dual-Mode)

> **Périmètre** : Ce document spécifie les mécanismes d'authentification de l'API `/api/v1/` reposant sur **Laravel Sanctum**, couvrant le mode Web SPA (cookies stateful + CSRF) et le mode Mobile Flutter (Personal Access Tokens liés à un appareil enregistré dans `user_devices`).

---

## 1. Vue d'ensemble de l'architecture dual-mode

BETLAB s'appuie sur un moteur unique **Laravel Sanctum** configuré pour servir simultanément deux classes de clients sans compromis sur la sécurité :

| Critère | Client Web SPA (React) | Client Mobile (Flutter) & API |
| :--- | :--- | :--- |
| **Mécanisme** | Cookie de session chiffré `HttpOnly` + jeton CSRF | Bearer Personal Access Token (PAT) |
| **En-tête d'auth** | Automatique via `Cookie` + `X-XSRF-TOKEN` | `Authorization: Bearer <plain_text_token>` |
| **Stockage client** | Géré par le navigateur (inaccessible en JS) | `flutter_secure_storage` (Keystore / Keychain) |
| **Liaison appareil** | Empreinte de session serveur (`sessions`) | Liaison obligatoire à `user_devices.device_uuid` |
| **Protection CSRF** | Obligatoire (`/sanctum/csrf-cookie`) | Non applicable (authentification par en-tête Bearer) |
| **Révocation** | Destruction de session serveur (`POST /auth/logout`) | Révocation granulaire du token ou de l'appareil |
| **Support Bearer SPA** | Optionnel uniquement pour clients OpenAPI/tests | Mode natif exclusif |

> **RG-AUTH-001 (Interdiction du stockage de tokens en `localStorage`)** : Le frontend Web React SPA ne doit **jamais** stocker de token d'authentification dans `localStorage` ou `sessionStorage`. Il utilise exclusivement les cookies `HttpOnly`, `Secure`, `SameSite=Lax` fournis par Sanctum.

---

## 2. Flux d'authentification Web SPA (Cookie Stateful + CSRF)

### 2.1 Prérequis de configuration

- `SANCTUM_STATEFUL_DOMAINS=app.betlab.app,localhost:5173`
- `SESSION_DRIVER=redis`
- `SESSION_COOKIE=betlab_session`
- `SESSION_SECURE_COOKIE=true` (en production / staging HTTPS)
- `SESSION_HTTP_ONLY=true`
- `SESSION_SAME_SITE=lax`
- CORS configuré avec `supports_credentials => true` et liste explicite d'origines autorisées (jamais `*`).

### 2.2 Séquence de connexion Web SPA

```mermaid
sequenceDiagram
    participant SPA as Web React SPA
    participant API as API Laravel Sanctum
    participant Redis as Redis Session Store

    SPA->>API: GET /sanctum/csrf-cookie (credentials: include)
    API-->>SPA: 204 No Content + Set-Cookie: XSRF-TOKEN & betlab_session
    SPA->>API: POST /api/v1/auth/login (X-XSRF-TOKEN + email/password)
    API->>API: Verification Argon2id + statut compte + brute-force check
    API->>Redis: Regeneration ID de session (anti-fixation)
    API-->>SPA: 200 OK { data: { user, roles, subscription } } + Set-Cookie
    SPA->>API: GET /api/v1/auth/me (Cookie automatique)
    API-->>SPA: 200 OK { data: { user, permissions, plan_features } }
```

### 2.3 Exemple HTTP — Connexion Web SPA

**Étape 1 : Initialisation CSRF**
```http
GET /sanctum/csrf-cookie HTTP/1.1
Host: api.betlab.app
Origin: https://app.betlab.app
Accept: application/json
```

**Étape 2 : Authentification**
```http
POST /api/v1/auth/login HTTP/1.1
Host: api.betlab.app
Origin: https://app.betlab.app
Accept: application/json
Content-Type: application/json
X-XSRF-TOKEN: <valeur-decodee-du-cookie-XSRF-TOKEN>

{
  "email": "analyst@betlab.app",
  "password": "StrongPassword!2026",
  "remember": true
}
```

**Réponse `200 OK`**
```json
{
  "data": {
    "user": {
      "id": "a1b2c3d4-e5f6-47a8-9b0c-1d2e3f4a5b6c",
      "name": "Jean-Marc Obiang",
      "email": "analyst@betlab.app",
      "email_verified_at": "2026-03-10T11:15:00Z",
      "roles": ["user"]
    },
    "subscription": {
      "plan_code": "pro",
      "status": "active",
      "current_period_end": "2026-06-10T11:15:00Z"
    }
  },
  "meta": {
    "request_id": "req_01J9X8A1B2C3D4E5F6G7",
    "timestamp": "2026-05-14T15:00:00Z"
  }
}
```

---

## 3. Flux d'authentification Mobile Flutter (Bearer Token lié à l'appareil)

### 3.1 Enregistrement d'appareil (`user_devices`)

Tout appel d'authentification depuis Flutter doit fournir les métadonnées d'appareil afin d'enregistrer ou mettre à jour une ligne dans `user_devices` :

- `device_uuid` : UUID v4 généré au premier lancement et persisté dans `flutter_secure_storage`.
- `device_name` : Modèle lisible (ex. `"Samsung Galaxy S24"`, `"iPhone 15 Pro"`).
- `platform` : `android` | `ios`.
- `app_version` : Version applicative (ex. `"1.4.2"`).
- `push_token` : Jeton FCM / APNs optionnel pour les notifications de règlement et de backtest.

### 3.2 Séquence de connexion Mobile

```mermaid
sequenceDiagram
    participant App as App Flutter (Secure Storage)
    participant API as API Laravel Sanctum
    participant DB as Base de donnees

    App->>API: POST /api/v1/auth/login (email, password, device_uuid, platform)
    API->>DB: Verification identifiants (Argon2id)
    API->>DB: Upsert user_devices (user_id, device_uuid, last_seen_at)
    API->>DB: Revocation ancien token de ce device_uuid + creation nouveau PAT
    API-->>App: 200 OK { data: { token, token_type: "Bearer", expires_at, user, device } }
    App->>App: Stockage chiffre du token dans flutter_secure_storage
    App->>API: GET /api/v1/auth/me (Authorization: Bearer <token>, X-Device-UUID: <uuid>)
    API->>DB: Validation token + coherence device_uuid actif
    API-->>App: 200 OK { data: { user, permissions, plan_features } }
```

### 3.3 Exemple HTTP — Connexion Mobile

```http
POST /api/v1/auth/login HTTP/1.1
Host: api.betlab.app
Accept: application/json
Content-Type: application/json

{
  "email": "analyst@betlab.app",
  "password": "StrongPassword!2026",
  "auth_mode": "token",
  "device": {
    "device_uuid": "7f9c24b0-4e1a-4c90-b2a1-9e8d7c6b5a4f",
    "device_name": "Pixel 8 Pro",
    "platform": "android",
    "app_version": "1.2.0",
    "push_token": "fcm_token_example_placeholder"
  }
}
```

**Réponse `200 OK`**
```json
{
  "data": {
    "token": "42|9xK2mP7qR4sT6vW8yZ0aB3cD5eF7gH9jK1lM3nO5",
    "token_type": "Bearer",
    "expires_at": "2026-06-13T15:00:00Z",
    "device": {
      "id": "d8e7f6a5-b4c3-42d1-9e0f-1a2b3c4d5e6f",
      "device_uuid": "7f9c24b0-4e1a-4c90-b2a1-9e8d7c6b5a4f",
      "device_name": "Pixel 8 Pro",
      "platform": "android"
    },
    "user": {
      "id": "a1b2c3d4-e5f6-47a8-9b0c-1d2e3f4a5b6c",
      "name": "Jean-Marc Obiang",
      "email": "analyst@betlab.app",
      "roles": ["user"]
    }
  },
  "meta": {
    "request_id": "req_01J9X8B2C3D4E5F6G7H8",
    "timestamp": "2026-05-14T15:00:00Z"
  }
}
```

> **RG-AUTH-002 (Vérification `X-Device-UUID`)** : Pour les clients mobiles, l'en-tête `X-Device-UUID` est comparé au `device_uuid` associé au Personal Access Token. En cas de discordance ou d'appareil révoqué, le serveur retourne `401 AUTH_DEVICE_REVOKED`.

---

## 4. Cycle de vie du compte et des identifiants

### 4.1 Inscription (`POST /api/v1/auth/register`)

1. Validation stricte : `name`, `email` (unique, normalisé en minuscules), `password` (minimum 10 caractères, complexité vérifiée, contrôle contre les mots de passe compromis via `Password::uncompromised()`), `accept_terms: true`, `acknowledge_virtual_only: true`.
2. Hachage du mot de passe via **Argon2id**.
3. Attribution atomique :
   - Rôle RBAC `user`.
   - Abonnement par défaut `free` (lié à la table `plans`).
   - Portefeuille virtuel par défaut avec écriture initiale `initial_capital` dans `portfolio_transactions`.
4. Envoi d'un e-mail signé temporaire (TTL 60 minutes) pour la vérification d'adresse.

### 4.2 Vérification d'adresse e-mail (`POST /api/v1/auth/email/verify`)

- Lien signé HMAC (`id`, `hash`, `expires`, `signature`) vérifié côté serveur.
- Les actions sensibles (création de backtest, participation à un challenge, souscription payante) exigent `email_verified_at !== null`, sinon `403 AUTH_EMAIL_NOT_VERIFIED`.
- Renvoi limité à 1 requête toutes les 60 secondes (`POST /api/v1/auth/email/resend`).

### 4.3 Réinitialisation du mot de passe

1. `POST /api/v1/auth/password/forgot` : Accepte `{ "email": "..." }`. Retourne **toujours** `200 OK` avec un message générique (protection contre l'énumération d'utilisateurs).
2. Jeton aléatoire cryptographique stocké haché en base (`password_reset_tokens`), TTL strict de **30 minutes**, usage unique.
3. `POST /api/v1/auth/password/reset` : Valide le jeton, met à jour le hash Argon2id, **révoque immédiatement toutes les sessions actives et tous les Personal Access Tokens existants**, et envoie un e-mail d'alerte sécurité.

---

## 5. Rotation, expiration et révocation des tokens

| Paramètre | Web SPA (Session) | Mobile Flutter (PAT Sanctum) |
| :--- | :--- | :--- |
| Durée d'inactivité maximale | 120 minutes (glissante) | 30 jours (`expires_at` sur `personal_access_tokens`) |
| Option « Rester connecté » | Cookie remember 14 jours (rotatif) | Rotation silencieuse via `POST /api/v1/auth/refresh` |
| Révocation unitaire | `POST /api/v1/auth/logout` | `POST /api/v1/auth/logout` ou `DELETE /api/v1/devices/{id}` |
| Révocation globale | `POST /api/v1/auth/logout-all` | `POST /api/v1/auth/logout-all` (invalide Web + tous mobiles) |
| Changement de mot de passe | Révocation de toutes les autres sessions | Révocation de tous les PAT existants |
| Suspension de compte par Admin | Invalidation immédiate (middleware `EnsureAccountActive`) | Invalidation immédiate + purge des tokens |

### 5.1 Gestion des appareils (`/api/v1/devices`)

L'utilisateur peut consulter à tout moment la liste de ses appareils mobiles actifs (`GET /api/v1/devices`) : nom, plateforme, dernière activité, dernière IP tronquée/géolocalisée, statut de synchronisation. La suppression (`DELETE /api/v1/devices/{id}`) révoque immédiatement le token Sanctum lié à cet appareil et bloque toute synchronisation offline ultérieure depuis cet équipement.

---

## 6. Inspection du contexte authentifié (`GET /api/v1/auth/me`)

Cet endpoint sert de source de vérité unique au démarrage de React et Flutter pour hydrater l'état utilisateur, ses permissions RBAC et les capacités effectives de son abonnement (lues depuis `plans` + `plan_features`, jamais codées en dur côté client) :

```json
{
  "data": {
    "user": {
      "id": "a1b2c3d4-e5f6-47a8-9b0c-1d2e3f4a5b6c",
      "name": "Jean-Marc Obiang",
      "email": "analyst@betlab.app",
      "email_verified_at": "2026-03-10T11:15:00Z",
      "status": "active"
    },
    "roles": ["user"],
    "permissions": [
      "portfolios.manage",
      "tickets.simulate",
      "strategies.manage",
      "backtests.run",
      "challenges.participate",
      "sync.execute"
    ],
    "subscription": {
      "plan_code": "pro",
      "plan_name": "Pro Quant",
      "status": "active",
      "current_period_end": "2026-06-10T11:15:00Z",
      "features": {
        "max_portfolios": 10,
        "max_strategies": 25,
        "max_backtests_per_month": 200,
        "historical_depth_years": 5,
        "walk_forward_enabled": true,
        "monte_carlo_enabled": true,
        "export_csv_pdf": true
      }
    },
    "preferences": {
      "locale": "fr",
      "timezone": "Africa/Libreville",
      "odds_format": "decimal",
      "default_currency": "EUR"
    }
  },
  "meta": {
    "request_id": "req_01J9X8C9D0E1F2G3H4J5",
    "timestamp": "2026-05-14T15:02:10Z"
  }
}
```

---

## 7. Références croisées

- [Gestion détaillée des sessions et appareils](../security/gestion-sessions.md)
- [Gestion des permissions RBAC et quotas](../security/gestion-permissions.md)
- [Workflow d'inscription utilisateur](../workflows/inscription-utilisateur.md)
- [Codes d'erreur API (`AUTH_*`)](./erreurs-api.md)
