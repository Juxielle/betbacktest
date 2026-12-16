# Référence Complète de Configuration (`.env`) — BETLAB

> **Règle de sécurité absolue** : Aucune valeur secrète de `staging` ou `production` ne doit jamais être commitée dans Git. Tout renommage de marque passe exclusivement par la variable centralisée **`BETLAB_APP_NAME`** (défaut : `BETLAB`).

---

## 1. Backend (`backend/.env`)

### 1.1 Identité Application & Sécurité de Base

| Variable | Exemple / Défaut | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `BETLAB_APP_NAME` | `BETLAB` | Oui | Nom centralisé de la marque (utilisé dans emails, exports, API health, UI). |
| `APP_NAME` | `${BETLAB_APP_NAME}` | Oui | Nom Laravel synchronisé avec `BETLAB_APP_NAME`. |
| `APP_ENV` | `local` / `testing` / `staging` / `production` | Oui | Environnement courant (contrôle le hard-block `synthetic_dev`). |
| `APP_KEY` | `base64:...` | Oui | Clé de chiffrement AES-256-CBC unique par environnement (`php artisan key:generate`). |
| `APP_DEBUG` | `false` (prod) | Oui | Doit impérativement être `false` en staging et production. |
| `APP_URL` | `https://api.betlab.app` | Oui | URL publique canonique du backend. |
| `APP_TIMEZONE` | `UTC` | Oui | **Toujours `UTC`** — aucune conversion timezone côté persistance SQL. |
| `FRONTEND_URL` | `https://app.betlab.app` | Oui | URL SPA Web (liens de reset mot de passe, vérification email, CORS). |
| `CORS_ALLOWED_ORIGINS` | `https://app.betlab.app` | Oui | Origines CORS strictement autorisées (séparées par virgules). |

### 1.2 Base de Données MySQL 8 & Connexion Read Replica

| Variable | Exemple / Défaut | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `DB_CONNECTION` | `mysql` | Oui | Moteur SQL (MySQL 8.0 InnoDB obligatoire). |
| `DB_HOST` | `127.0.0.1` | Oui | Hôte primaire écriture/lecture. |
| `DB_READ_HOST` | `127.0.0.1` | Non | Hôte Read Replica (production) pour requêtes analytiques / backtesting lecture. |
| `DB_PORT` | `3306` | Oui | Port MySQL (`3307` en dev hybride si conflit Laragon). |
| `DB_DATABASE` | `betlab` | Oui | Nom de la base (`betlab_testing` en tests). |
| `DB_USERNAME` | `betlab_app` | Oui | Compte applicatif à privilèges minimaux (pas `root` en prod). |
| `DB_PASSWORD` | `***` | Oui | Mot de passe fort issu du gestionnaire de secrets. |
| `DB_STRICT_MODE` | `true` | Oui | Active `STRICT_TRANS_TABLES` (rejet troncature silencieuse `DECIMAL`). |

### 1.3 Redis, Cache, Sessions & Files de Travaux (Queues)

| Variable | Exemple / Défaut | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `REDIS_CLIENT` | `phpredis` | Oui | Client Redis recommandé pour les performances. |
| `REDIS_HOST` | `127.0.0.1` | Oui | Hôte Redis 7. |
| `REDIS_PASSWORD` | `***` | Prod | Mot de passe Redis obligatoire hors `local`. |
| `REDIS_PORT` | `6379` | Oui | Port Redis. |
| `REDIS_DB` | `0` | Oui | Index base Redis pour queues/locks. |
| `REDIS_CACHE_DB` | `1` | Oui | Index base Redis isolé pour le cache applicatif. |
| `CACHE_STORE` | `redis` | Oui | Driver de cache principal. |
| `QUEUE_CONNECTION` | `redis` | Oui | Driver de files asynchrones (`critical`, `settlement`, `default`, `backtests`). |
| `BACKTEST_QUEUE_TIMEOUT` | `180` | Oui | Timeout max (secondes) d'un `RunBacktestJob`. |

### 1.4 Authentification Sanctum & Rate Limiting

| Variable | Exemple / Défaut | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `SANCTUM_STATEFUL_DOMAINS` | `app.betlab.app,localhost:5173` | Oui | Domaines SPA Web autorisés si mode cookie/CSRF utilisé. |
| `SANCTUM_TOKEN_EXPIRATION_MINUTES` | `10080` (7 jours) | Oui | Durée de vie des tokens mobiles/API. |
| `RATE_LIMIT_AUTH_PER_MIN` | `10` | Oui | Limite tentatives `/auth/login` et `/auth/register` par IP/email. |
| `RATE_LIMIT_API_PER_MIN` | `120` | Oui | Limite globale par utilisateur authentifié sur `/api/v1/*`. |
| `RATE_LIMIT_SYNC_PER_MIN` | `30` | Oui | Limite appels `/api/v1/sync/batch` par appareil. |

### 1.5 Données Sportives & Origine des Données (`data_origin`)

| Variable | Exemple / Défaut | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `SPORTS_DATA_DRIVER` | `synthetic` (local) / `provider_a` (prod) | Oui | Adaptateur actif implémentant `SportsDataProviderInterface`. |
| `SPORTS_DATA_API_BASE_URL` | `https://api.provider.example/v3` | Prod | Endpoint du fournisseur de données sportives sous licence. |
| `SPORTS_DATA_API_KEY` | `***` | Prod | Clé API fournisseur (jamais loggée). |
| `SPORTS_DATA_TIMEOUT_SEC` | `10` | Oui | Timeout HTTP appels fournisseurs + circuit breaker. |
| `BETLAB_ALLOW_SYNTHETIC_DATA` | `true` (local) / `false` (prod) | Oui | Autorise ou bloque strictement les données `synthetic_dev`. |
| `BETLAB_DEV_ADMIN_EMAIL` | `admin@betlab.local` | Local | Email du compte admin généré par le seeder de développement uniquement. |
| `BETLAB_DEV_ADMIN_PASSWORD` | `***` | Local | Mot de passe du seeder de dev (ignoré en production). |

### 1.6 Paiements d'Abonnements SaaS *(Hors Jeu — Abonnement Logiciel Uniquement)*

| Variable | Exemple / Défaut | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `BILLING_DEFAULT_PROVIDER` | `stripe` | Oui | Passerelle principale (`stripe`, `paystack`, `flutterwave`, `mock` en dev). |
| `STRIPE_KEY` / `STRIPE_SECRET` | `pk_test_...` / `sk_test_...` | Prod/Stg | Clés Stripe (abonnements Pro/Premium uniquement). |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` | Prod/Stg | Secret HMAC de vérification stricte des webhooks Stripe. |
| `PAYSTACK_SECRET_KEY` | `sk_test_...` | Optionnel | Passerelle régionale Afrique (abonnements SaaS). |
| `FLUTTERWAVE_SECRET_HASH` | `***` | Optionnel | Hash de vérification webhook Flutterwave. |

### 1.7 Quotas Plans, Localisation, Mail & Feature Flags

| Variable | Exemple / Défaut | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `BETLAB_DEFAULT_LOCALE` | `fr` | Oui | Langue par défaut (`fr`, `en`). |
| `BETLAB_SUPPORTED_LOCALES` | `fr,en` | Oui | Langues supportées par l'API. |
| `BETLAB_QUOTA_FREE_BANKROLLS` | `1` | Oui | Nombre max de bankrolls virtuelles actives en plan Free. |
| `BETLAB_QUOTA_FREE_BACKTESTS_MONTH` | `3` | Oui | Backtests simples mensuels autorisés en plan Free. |
| `BETLAB_QUOTA_PRO_BANKROLLS` | `10` | Oui | Bankrolls virtuelles actives en plan Pro. |
| `BETLAB_FEATURE_WALK_FORWARD` | `true` | Oui | Feature flag global pour le moteur Walk-Forward (Premium). |
| `BETLAB_FEATURE_MOBILE_SYNC` | `true` | Oui | Active les endpoints `/api/v1/sync/*`. |
| `MAIL_MAILER` / `MAIL_HOST` / `MAIL_PORT` | `smtp` / `127.0.0.1` / `1025` | Oui | Configuration transactionnelle (Mailpit en local, SES/Postmark en prod). |
| `SENTRY_LARAVEL_DSN` | `https://...@sentry.io/...` | Prod/Stg | Collecte erreurs applicatives (avec scrubbing PII activé). |
| `LOG_CHANNEL` / `LOG_LEVEL` | `json_stack` / `info` | Oui | Logs structurés JSON sans données sensibles ni tokens. |

---

## 2. Frontend Web (`web/.env.local` / `.env.production`)

> **Attention Vite** : toutes les variables préfixées par `VITE_` sont embarquées dans le bundle JavaScript public. **Ne jamais placer de secret** (clé API privée, secret webhook, mot de passe) dans une variable `VITE_*`.

| Variable | Exemple Local | Exemple Production | Description |
| :--- | :--- | :--- | :--- |
| `VITE_APP_NAME` | `BETLAB` | `BETLAB` | Nom affiché dans `<title>`, navbar et mentions légales. |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000/api/v1` | `https://api.betlab.app/api/v1` | URL racine des appels Axios / TanStack Query. |
| `VITE_DEFAULT_LOCALE` | `fr` | `fr` | Langue initiale de l'interface (`fr` / `en`). |
| `VITE_ENABLE_SYNTHETIC_BANNER` | `true` | `true` | Affiche un bandeau d'avertissement si `data_origin === 'synthetic_dev'`. |
| `VITE_STRIPE_PUBLIC_KEY` | `pk_test_...` | `pk_live_...` | Clé **publique** uniquement pour le checkout abonnement SaaS. |
| `VITE_SENTRY_DSN` | *(vide)* | `https://...@sentry.io/...` | Suivi d'erreurs frontend (sourcemap uploadée en CI uniquement). |

---

## 3. Application Mobile (`mobile/` — `--dart-define` / Flavors)

La configuration mobile utilise des variables injectées à la compilation via `--dart-define-from-file=config/{env}.json` (fichiers de prod exclus de Git).

| Clé `--dart-define` | Exemple `dev.json` | Exemple `prod.json` | Description |
| :--- | :--- | :--- | :--- |
| `BETLAB_APP_NAME` | `BETLAB` | `BETLAB` | Nom centralisé de la marque dans l'app. |
| `APP_ENV` | `local` | `production` | Flavor courant (`local`, `staging`, `production`). |
| `API_BASE_URL` | `http://10.0.2.2:8000/api/v1` | `https://api.betlab.app/api/v1` | Base URL Dio (HTTPS + Certificate Pinning optionnel en prod). |
| `SYNC_INTERVAL_MINUTES` | `15` | `15` | Fréquence minimale `Workmanager` de synchronisation arrière-plan. |
| `SYNC_BATCH_MAX_SIZE` | `25` | `25` | Taille maximale d'un lot envoyé à `POST /api/v1/sync/batch`. |
| `SENTRY_DSN` | *(vide)* | `https://...@sentry.io/...` | Monitoring crashs Flutter. |

---

## 4. Règles Zéro Fuite de Secrets (Zero-Secret-Leak Policy)

1. **Pre-commit & CI Secret Scanning** : exécution systématique de `gitleaks` sur chaque commit/PR bloquant tout motif de clé (`sk_live_`, `whsec_`, `AKIA`, `base64:` non-exemple, mots de passe).
2. **Sanitisation des logs** : le logger Laravel masque automatiquement les champs `password`, `password_confirmation`, `token`, `authorization`, `api_key`, `secret`, `card_number`.
3. **Configuration cachée en prod** : `php artisan config:cache` exécuté au déploiement ; aucune lecture directe de `env()` n'est autorisée dans le code applicatif hors `config/*.php` (vérifié par Larastan).
4. **Rotation** : rotation trimestrielle des clés API fournisseurs et rotation immédiate en cas de départ d'un membre ou d'exposition suspectée.
