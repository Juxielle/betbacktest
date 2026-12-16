# Workflow — Inscription Utilisateur & Onboarding Initial

> **Identifiant** : `WF-001` | **Domaine** : Auth, Bankroll & Subscriptions  
> **Objectif** : Créer un compte utilisateur sécurisé, vérifier son adresse e-mail, provisionner atomiquement son plan `free` et son portefeuille virtuel par défaut (avec écriture initiale au ledger), puis enregistrer ses préférences d'onboarding.

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteur principal** | Visiteur (`visitor`) via Web React SPA ou Application Mobile Flutter |
| **Systèmes impliqués** | API Laravel (`/api/v1/auth/register`), PostgreSQL/MySQL, Redis Queue, Service E-mail (SMTP/Transactional) |
| **Préconditions** | L'adresse e-mail n'est pas déjà enregistrée ; l'utilisateur accepte les CGU et confirme explicitement la nature 100 % virtuelle sans argent réel (`acknowledge_virtual_only: true`). |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    actor User as Visiteur (Web / Flutter)
    participant API as API Laravel (/api/v1)
    participant DB as Base de donnees (ACID)
    participant Queue as Redis Queue (Mail)

    User->>API: POST /api/v1/auth/register (name, email, password, accept_terms, acknowledge_virtual_only, device?)
    API->>API: Validation FormRequest + Rate Limit + Password::uncompromised()
    API->>DB: BEGIN TRANSACTION
    API->>DB: INSERT users (Argon2id hash, status=active, email_verified_at=NULL)
    API->>DB: ATTACH role "user" + INSERT user_consents (CGU + virtual_only)
    API->>DB: SELECT plan "free" + INSERT subscriptions (status=active)
    API->>DB: INSERT portfolios (name="Bankroll Principale", initial_capital="1000.00", current_balance="1000.00", is_default=true)
    API->>DB: INSERT portfolio_transactions (type="initial_capital", amount="1000.00", balance_after="1000.00")
    API->>DB: INSERT user_preferences (locale, timezone, odds_format="decimal")
    API->>DB: (Si mobile) INSERT user_devices + Sanctum PAT
    API->>DB: COMMIT TRANSACTION
    API->>Queue: Dispatch SendEmailVerificationNotification (lien signe TTL 60 min)
    API-->>User: 201 Created { data: { user, default_portfolio, subscription, token? } }

    Note over User,API: Verification d'adresse e-mail
    User->>API: POST /api/v1/auth/email/verify (id, hash, expires, signature)
    API->>API: Verification signature HMAC & expiration
    API->>DB: UPDATE users SET email_verified_at = NOW()
    API-->>User: 200 OK { data: { email_verified_at } }

    Note over User,API: Etape d'onboarding (preferences)
    User->>API: PATCH /api/v1/preferences (timezone, default_currency, favorite_sports)
    API->>DB: UPDATE user_preferences
    API-->>User: 200 OK { data: { preferences } }
```

---

## 3. Déroulement étape par étape

1. **Soumission du formulaire** : Le client envoie `POST /api/v1/auth/register` avec `name`, `email`, `password`, `password_confirmation`, `accept_terms: true`, `acknowledge_virtual_only: true`, ainsi que `locale`/`timezone` détectés et (sur mobile) l'objet `device`.
2. **Contrôles de sécurité et validation** :
   - Rate limiting par IP (3 inscriptions / min max).
   - Normalisation de l'e-mail (trim + minuscules) et vérification d'unicité.
   - Vérification de robustesse du mot de passe (min. 10 caractères, contrôle `uncompromised`).
3. **Provisioning transactionnel atomique (ACID)** :
   - Création de l'enregistrement `users` avec hash **Argon2id**.
   - Attribution du rôle RBAC `user` (jamais fourni par le client).
   - Enregistrement des consentements horodatés dans `user_consents` (CGU version courante + mention 100 % virtuel).
   - Rattachement au plan `free` lu depuis la table `plans` (avec ses `plan_features` dynamiques).
   - Création du portefeuille virtuel par défaut (`initial_capital = "1000.00"`, `current_balance = "1000.00"`, `locked_balance = "0.00"`, `is_default = true`) et écriture initiale immuable `initial_capital` dans `portfolio_transactions`.
   - Création de `user_preferences` (langue, fuseau horaire, format de cotes `decimal`).
   - En mode Web SPA : ouverture de session Sanctum régénérée ; en mode Flutter : enregistrement de `user_devices` et émission du premier PAT Bearer.
4. **Envoi asynchrone de l'e-mail de vérification** : Un lien signé HMAC expirant sous 60 minutes est envoyé via Redis Queue.
5. **Activation complète** : Une fois l'e-mail confirmé via `POST /api/v1/auth/email/verify`, toutes les actions protégées (validation de tickets, lancement de backtests, souscription payante, challenges) sont débloquées.
6. **Onboarding guidé** : L'utilisateur ajuste ses préférences (`PATCH /api/v1/preferences`) et peut immédiatement simuler son premier ticket ou explorer les stratégies exemples.

---

## 4. Cas d'erreur et branches alternatives

| Scénario | Code HTTP / Erreur | Comportement attendu |
| :--- | :--- | :--- |
| Adresse e-mail déjà existante | `422 VALIDATION_ERROR` | Rejet sans modifier le compte existant |
| Mention `acknowledge_virtual_only` non cochée | `422 VALIDATION_ERROR` | Blocage impératif (règle réglementaire RG-DATA-002) |
| Lien de vérification expiré (> 60 min) | `400 AUTH_RESET_TOKEN_INVALID` | L'utilisateur appelle `POST /api/v1/auth/email/resend` (throttlé 1/min) |
| Action sensible avant vérification e-mail | `403 AUTH_EMAIL_NOT_VERIFIED` | Navigation lecture seule autorisée ; mutations critiques bloquées |
| Échec envoi SMTP | Aucun rollback compte | Le compte reste créé ; le job queue retente avec backoff exponentiel (3 tentatives) |

---

## 5. Critères d'acceptation et invariants

- `SUM(portfolio_transactions.amount)` pour le portefeuille créé égale exactement `"1000.00"` (`DECIMAL(15,2)`).
- Aucune transaction partielle n'est possible : un compte `user` possède toujours à la naissance 1 rôle `user`, 1 abonnement `free` actif et 1 portefeuille virtuel par défaut.
- Aucun mot de passe en clair n'apparaît dans les logs applicatifs.
