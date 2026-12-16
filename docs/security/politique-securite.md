# Politique de Sécurité Applicative — BETLAB

> **Périmètre** : Architecture de sécurité défensive de la plateforme SaaS **BETLAB** (backend Laravel API, Web SPA React, Mobile Flutter, travailleurs Redis/Horizon, passerelles de paiement SaaS et fournisseurs de données sportives).

---

## 1. Principes fondamentaux de sécurité (Defense in Depth)

1. **Moindre privilège (*Least Privilege*)** : Séparation stricte des rôles RBAC (`visitor`, `user`, `admin`, `super_admin`), des accès base de données et des comptes de service.
2. **Confiance zéro côté client (*Never Trust the Client*)** : Toutes les validations de quotas, soldes virtuels, heures de coup d'envoi, cotes officielles (`odds_snapshot_id`) et droits d'abonnement sont recalculées côté serveur.
3. **Intégrité financière virtuelle & facturation SaaS** : Aucun `FLOAT`, transactions SQL ACID avec verrouillage pessimiste (`SELECT ... FOR UPDATE`), ledger immuable append-only, zéro stockage de données de carte bancaire.
4. **Transparence et traçabilité** : Journalisation immuable de toutes les actions critiques dans `audit_logs` et corrélation bout en bout via `X-Request-Id`.

---

## 2. Cryptographie et gestion des mots de passe

- **RG-SEC-001 (Hachage Argon2id)** : Les mots de passe utilisateurs sont hachés exclusivement via **Argon2id** (`PASSWORD_ARGON2ID` : `memory >= 65536 KiB`, `time >= 4`, `threads = 1`), avec repli Bcrypt coût ≥ 12 uniquement si l'extension système l'impose.
- **Politique de robustesse** : Minimum 10 caractères, contrôle de compromission (`Password::uncompromised()` via k-anonymity HIBP), interdiction de réutiliser le mot de passe courant lors d'un changement.
- **Chiffrement applicatif** : Les clés API des fournisseurs sportifs (`data_providers.credentials_encrypted`) et jetons sensibles stockés en base sont chiffrés via AES-256-GCM (`Crypt::encryptString` Laravel avec rotation planifiée de `APP_KEY`).
- **Transport** : TLS 1.3 obligatoire (TLS 1.2 minimal toléré avec suites AEAD uniquement), HSTS activé (`Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`).

---

## 3. Protections contre les vulnérabilités web et API (OWASP Top 10)

### 3.1 Protection contre les injections (SQLi, NoSQL, Command Injection, Code Injection)

- **SQLi** : Requêtes paramétrées obligatoires via Eloquent ORM et Query Builder avec *bindings* préparés. Interdiction formelle d'interpoler une variable utilisateur dans `DB::raw()`, `whereRaw()` ou `orderByRaw()`. Les paramètres `filter[...]` et `sort` sont filtrés par liste blanche stricte.
- **Moteur de stratégies (Zéro exécution de code arbitraire)** : Les stratégies de backtesting sont exclusivement des arbres déclaratifs JSON (`AND`/`OR`, indicateurs et opérateurs en liste blanche). **Aucune** utilisation de `eval()`, d'expressions dynamiques PHP ou d'interpréteur non sandboxé n'est autorisée.

### 3.2 Protection XSS, CSRF et SSRF

- **XSS** :
  - API exclusivement JSON (`Content-Type: application/json`, en-tête `X-Content-Type-Options: nosniff`).
  - React SPA : échappement natif JSX, interdiction de `dangerouslySetInnerHTML` hors contenus admin préalablement assainis (HTML Purifier / DOMPurify).
  - En-tête **Content-Security-Policy (CSP)** strict sans `unsafe-inline` pour les scripts, et cookies de session `HttpOnly` empêchant tout vol par script.
- **CSRF** :
  - Flux Web SPA protégé par le couple cookie `SameSite=Lax` + en-tête `X-XSRF-TOKEN` validé par Laravel Sanctum sur toute mutation d'état.
  - CORS verrouillé sur une liste blanche d'origines explicites (`https://app.betlab.app`, `https://admin.betlab.app`).
- **SSRF (Server-Side Request Forgery)** :
  - Les connecteurs fournisseurs (`SportsDataProviderInterface`, `OddsProviderInterface`) utilisent uniquement des hôtes HTTPS pré-enregistrés et validés par le `super_admin`.
  - Blocage réseau sortant vers les plages IP privées RFC 1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), loopback (`127.0.0.0/8`) et métadonnées cloud (`169.254.169.254`).

---

## 4. Gestion stricte des secrets et intégrations tierces

- **RG-SEC-002 (Zéro exposition de secrets)** :
  - Les clés API des fournisseurs sportifs/cotes, les clés secrètes de paiement (Stripe, Flutterwave, Mobile Money), les clés SMTP et `APP_KEY` ne résident **jamais** dans le dépôt Git, ni dans les bundles JavaScript React, ni dans le binaire Flutter.
  - En production, les secrets sont injectés via un gestionnaire de secrets (Vault / AWS Secrets Manager / variables d'environnement chiffrées) et masqués dans tous les logs (`***REDACTED***`).
  - Les endpoints admin (`GET /api/v1/admin/providers`) ne retournent jamais les secrets en clair (uniquement `has_credentials: true` et les 4 derniers caractères masqués).

### 4.1 Vérification des Webhooks de paiement (HMAC + Anti-Replay)

Tout webhook reçu sur `POST /api/v1/webhooks/payments/{provider}` doit passer 4 contrôles avant tout traitement :

1. **Signature cryptographique** : Comparaison en temps constant (`hash_equals`) de la signature HMAC-SHA256 calculée sur le **corps brut (`$request->getContent()`)** avec le secret webhook du fournisseur.
2. **Fenêtre temporelle (Anti-Replay)** : Rejet de tout événement dont le timestamp dépasse ±300 secondes.
3. **Déduplication idempotente** : Enregistrement atomique de `provider_event_id` dans `payment_webhook_events` (contrainte `UNIQUE`) afin qu'un webhook rejoué soit acquitté en `200 OK` sans double activation ni double facturation.
4. **Traitement asynchrone** : Mise en file d'un job dédié après validation de la signature pour répondre rapidement (< 500 ms) au fournisseur.

---

## 5. Limitation de débit (Rate Limiting) & Anti-Abus

| Zone protégée | Stratégie | Action en cas de dépassement |
| :--- | :--- | :--- |
| Connexion (`POST /auth/login`) | 5 tentatives / min par (IP + email) + verrouillage progressif (5 échecs -> 15 min) | `429 RATE_LIMITED` puis `423 AUTH_ACCOUNT_LOCKED` + alerte e-mail |
| Mot de passe oublié / Inscription | 3 requêtes / min / IP + challenge anti-bot optionnel | `429 RATE_LIMITED` |
| API métier | Quotas par minute dynamiques selon le palier d'abonnement (`60` à `600 req/min`) | `429` + en-têtes `X-RateLimit-*` et `Retry-After` |
| Backtests lourds | 10 soumissions / min + limite de jobs concurrents dans Redis | `429 QUOTA_CONCURRENT_BACKTESTS` |
| Administration | Rate limit + restriction IP/VPN optionnelle + 2FA recommandée | Blocage + alerte sécurité |

---

## 6. Journalisation de sécurité & Audit Trail (`audit_logs`)

La table `audit_logs` est **append-only** (aucun `UPDATE` ni `DELETE` autorisé au compte SQL applicatif).

### Événements obligatoirement journalisés

- Authentification : connexions échouées répétées, verrouillage de compte, réinitialisation mot de passe, révocation globale (`logout-all`).
- Sécurité & Permissions : tentatives d'accès refusées (`403` répétés, violations d'ownership IDOR), changements de rôles RBAC, création/révocation d'administrateurs.
- Administration métier : modification de `plans` / `plan_features`, modification de paramètres globaux, correction manuelle de score (`data_origin: manual_admin`), re-règlement de ticket (`POST /admin/tickets/{id}/resettle` avec motif obligatoire), modification de configuration fournisseur.
- Facturation : activation, changement de plan, échec de paiement (`past_due`), annulation d'abonnement.

Chaque entrée enregistre : `id` (UUID), `actor_user_id`, `actor_role`, `action`, `target_type`, `target_id`, `before_state` (JSON assaini), `after_state` (JSON assaini), `reason`, `ip_address`, `user_agent`, `request_id`, `created_at` (UTC).

---

## 7. Checklist OWASP Top 10 & Hygiène DevSecOps

| Risque OWASP | Contrôle concret BETLAB |
| :--- | :--- |
| **A01 — Broken Access Control** | Policies Laravel sur chaque modèle, UUID v4 non prédictibles, middleware RBAC + `EnsurePlanFeature` / `EnsurePlanQuota` |
| **A02 — Cryptographic Failures** | TLS 1.3, Argon2id, AES-256-GCM pour secrets en base, `flutter_secure_storage`, cookies `Secure`/`HttpOnly` |
| **A03 — Injection** | Requêtes préparées Eloquent, listes blanches `filter`/`sort`, moteur de stratégie déclaratif JSON sans `eval()` |
| **A04 — Insecure Design** | Ledger virtuel immuable, verrous `SELECT ... FOR UPDATE`, validation pré-match serveur, `Idempotency-Key` |
| **A05 — Security Misconfiguration** | `APP_DEBUG=false` en prod, en-têtes sécurité (CSP, HSTS, X-Frame-Options: DENY, Referrer-Policy), OpenAPI bloqué en prod |
| **A06 — Vulnerable Components** | `composer audit`, `npm audit`, `flutter pub outdated`, Dependabot/Renovate en CI |
| **A07 — Auth Failures** | Sanctum dual-mode, régénération session anti-fixation, révocation par appareil, anti-brute-force |
| **A08 — Software & Data Integrity** | Webhooks signés HMAC, snapshots de cotes immuables (`odds_snapshots`), `data_origin` explicite |
| **A09 — Logging & Monitoring Failures** | Logs JSON structurés avec `request_id`, `audit_logs` immuable, alertes anomalies (recon ledger, erreurs webhooks) |
| **A10 — SSRF** | Liste blanche stricte d'URLs fournisseurs HTTPS, blocage IPs internes/cloud metadata |

---

## 8. Références croisées

- [Gestion des permissions RBAC et abonnements](./gestion-permissions.md)
- [Protection des données et conformité RGPD](./protection-donnees.md)
- [Gestion des sessions Web et appareils mobiles](./gestion-sessions.md)
- [Authentification API Sanctum](../api/authentification.md)
