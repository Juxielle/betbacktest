# Gestion des Sessions Web & Appareils Mobiles — BETLAB

> **Périmètre** : Cycle de vie complet des sessions Web React SPA (cookies Sanctum + CSRF), des Personal Access Tokens mobiles liés aux appareils (`user_devices`), de la révocation unitaire et globale, ainsi que des défenses contre la force brute et les connexions suspectes.

---

## 1. Cycle de vie des sessions Web SPA (Cookies Stateful)

### 1.1 Attributs de sécurité des cookies

| Cookie | `HttpOnly` | `Secure` | `SameSite` | Durée de vie | Rôle |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `betlab_session` | `true` | `true` (prod/staging) | `Lax` | 120 min glissante (ou 14j si `remember`) | Identifiant chiffré de session Redis |
| `XSRF-TOKEN` | `false` (lu par Axios/Fetch) | `true` (prod/staging) | `Lax` | Synchronisé avec session | Jeton anti-CSRF transmis dans `X-XSRF-TOKEN` |

### 1.2 Règles anti-fixation et expiration

- **RG-SESS-001 (Régénération d'ID)** : L'identifiant de session est systématiquement régénéré (`$request->session()->regenerate()`) lors de toute connexion réussie, élévation de privilège ou changement de mot de passe.
- **RG-SESS-002 (Stockage Redis)** : Les sessions sont stockées dans Redis (`SESSION_DRIVER=redis`) indexées par `user_id` via un ensemble secondaire `user_sessions:{user_id}` permettant une invalidation instantanée lors d'un `logout-all` ou d'une suspension admin.
- **RG-SESS-003 (Déconnexion propre)** : `POST /api/v1/auth/logout` détruit la session Redis, régénère le jeton CSRF et expire les cookies côté navigateur.

---

## 2. Cycle de vie des tokens mobiles & liaison `user_devices`

### 2.1 Modèle d'association stricte (1 appareil = 1 token actif)

Chaque installation de l'application Flutter est identifiée par un `device_uuid` (UUID v4 généré au premier démarrage et conservé dans `flutter_secure_storage`) enregistré dans la table `user_devices` :

- Colonnes clés : `id`, `user_id`, `device_uuid`, `device_name`, `platform` (`android`|`ios`), `app_version`, `push_token`, `sanctum_token_id`, `last_seen_at`, `last_ip`, `revoked_at`.
- **RG-SESS-004 (Unicité token par appareil)** : Une nouvelle connexion depuis un `device_uuid` déjà enregistré révoque automatiquement son ancien `personal_access_tokens` avant d'en émettre un nouveau (évite l'accumulation de tokens orphelins).
- **RG-SESS-005 (Validation croisée à chaque requête)** : Le middleware `VerifyMobileDeviceBinding` vérifie que :
  1. Le token Sanctum est valide et non expiré (`expires_at > now()`).
  2. L'en-tête `X-Device-UUID` correspond exactement à `user_devices.device_uuid` lié au token.
  3. L'appareil n'est pas révoqué (`revoked_at IS NULL`).
- **Rotation périodique** : Lorsque le token mobile approche de son expiration (ex. < 7 jours restants), Flutter appelle `POST /api/v1/auth/refresh` pour obtenir un nouveau PAT et révoquer l'ancien atomiquement.

### 2.2 Machine à états d'une session / d'un appareil mobile

```mermaid
stateDiagram-v2
    [*] --> Active : Connexion validee (PAT emis + user_devices cree)
    Active --> Active : Requete valide (update last_seen_at / refresh rotation)
    Active --> Expired : expires_at atteint (30j sans refresh)
    Active --> RevokedByUser : logout / DELETE devices / logout-all
    Active --> RevokedBySecurity : Reset mot de passe / Suspension Admin / Anomalie
    Expired --> Active : Re-authentification (nouveau PAT)
    RevokedByUser --> [*] : Purge flutter_secure_storage + cache Drift
    RevokedBySecurity --> [*] : Purge forcee + blocage sync offline
```

---

## 3. Révocation granulaire et globale (« Déconnecter tous les appareils »)

| Scénario | Endpoint / Déclencheur | Effet exact côté serveur | Effet côté client |
| :--- | :--- | :--- | :--- |
| Déconnexion courante | `POST /api/v1/auth/logout` | Détruit session courante (Web) ou PAT courant (Mobile) | Redirection login + purge état mémoire |
| Révocation d'un appareil perdu/volé | `DELETE /api/v1/devices/{id}` | Marque `revoked_at = now()`, supprime le PAT associé, invalide `push_token` | Prochain appel mobile reçoit `401 AUTH_DEVICE_REVOKED` -> purge locale |
| Déconnecter tous les appareils | `POST /api/v1/auth/logout-all` | Supprime **toutes** les sessions Redis et **tous** les PAT Sanctum de l'utilisateur + marque tous les `user_devices` révoqués + log `audit_logs` | Tous les clients Web et Mobile sont déconnectés immédiatement |
| Changement / Reset mot de passe | `POST /api/v1/auth/password/reset` | Identique à `logout-all` + e-mail de confirmation | Reconnexion obligatoire |
| Suspension de compte par Admin | `PATCH /api/v1/admin/users/{id}` | Identique à `logout-all` + `status = suspended` | Retourne `403 AUTH_ACCOUNT_SUSPENDED` |

---

## 4. Protection contre la force brute et alertes de connexion suspecte

### 4.1 Verrouillage progressif anti-brute-force

1. Compteur Redis indexé sur `(sha256(email_normalise), ip_address)` et compteur global sur `sha256(email_normalise)`.
2. **Seuil 1 (5 tentatives échouées en 15 min)** : Verrouillage temporaire de 15 minutes (`423 AUTH_ACCOUNT_LOCKED` avec `unlock_at`).
3. **Seuil 2 (10 tentatives échouées en 1 heure)** : Verrouillage étendu à 60 minutes + envoi d'un e-mail d'alerte sécurité au titulaire du compte avec lien de réinitialisation sécurisé.
4. **Délai constant** : Le temps de réponse en cas d'e-mail inexistant simule un calcul Argon2id factice afin d'empêcher les attaques temporelles (*timing attacks*) d'énumération de comptes.

### 4.2 Détection et alertes de connexion suspecte

Une notification e-mail et in-app est envoyée automatiquement lors de :
- Connexion depuis un **nouvel appareil mobile** (`device_uuid` inédit).
- Connexion depuis un **nouveau pays / nouvelle zone géographique** (résolution GeoIP locale sans appel tiers bloquant).
- Changement de mot de passe ou révocation globale des sessions.

L'e-mail inclut l'horodatage UTC, l'appareil/navigateur, la localisation approximative et un lien direct vers la page de sécurité permettant d'exécuter « Déconnecter tous les appareils ».

---

## 5. Références croisées

- [Authentification API Sanctum](../api/authentification.md)
- [Politique de sécurité applicative](./politique-securite.md)
- [Protection des données et stockage mobile](./protection-donnees.md)
- [Workflow de synchronisation mobile](../workflows/synchronisation-mobile.md)
