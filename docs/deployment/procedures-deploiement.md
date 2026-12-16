# Procédures de Déploiement CI/CD, Monitoring & Rollback — BETLAB

> **Objectif** : Déployer Backend (`Laravel 12`), Web (`React/Vite`) et Mobile (`Flutter`) de manière reproductible, sécurisée, avec interruption nulle ou minimale (*zero-downtime*) et capacité de retour arrière rapide (*rollback*).

---

## 1. Pipeline CI/CD Complet

```mermaid
flowchart LR
    DEV["Commit / PR"] --> CI["CI: Lint, Larastan L8, TSC, Dart Analyze, Secret Scan"]
    CI --> TEST["CI: Pest + MySQL 8 (14 cas critiques), Vitest, flutter_test"]
    TEST --> BUILD["Build Artéfacts Immutables (Docker Image Backend + Bundle Web + App Bundles Mobile)"]
    BUILD --> STG["Déploiement Auto Staging + Migrations + Smoke Tests Playwright"]
    STG --> GATE["Validation Manuelle Release Manager (Tag SemVer vX.Y.Z)"]
    GATE --> PROD["Déploiement Production Zero-Downtime + Healthcheck + Monitoring"]
```

### Stratégie de branches & versioning
- `main` : toujours déployable en production (protégée, merge uniquement via PR approuvée + CI 100 % verte).
- `develop` (ou branches `feat/*`, `fix/*` courtes en trunk-based) : déploiement continu vers `staging`.
- **Tags SemVer** : `v1.0.0`, `v1.1.0`, etc. Chaque image Docker Backend et chaque build Web porte le hash Git immuable (`git rev-parse --short HEAD`).

---

## 2. Runbook de Déploiement Production (Zero-Downtime)

### 2.1 Règle d'or pour les migrations de base de données (Expand & Contract)
Pour permettre un déploiement sans coupure et un rollback sûr, toute migration destructive (suppression ou renommage de colonne) doit suivre le motif **Expand & Contract** en deux releases distinctes :
1. **Release N (Expand)** : ajout de la nouvelle colonne/index nullable, double écriture applicative si nécessaire, rétrocompatibilité avec le code `N-1`.
2. **Release N+1 (Contract)** : une fois 100 % des nœuds sur `N`, suppression de l'ancienne colonne.

### 2.2 Séquence de déploiement Backend (Laravel 12)
Exécutée automatiquement par le workflow CD sur tag `vX.Y.Z` :

```bash
# 1. Pré-vérification : sauvegarde pré-déploiement rapide (snapshot MySQL)
./scripts/trigger-predeploy-snapshot.sh

# 2. Pull de la nouvelle image Docker immuable
docker pull registry.betlab.app/betlab-backend:${RELEASE_TAG}

# 3. Exécution des migrations compatibles backward sur un conteneur éphémère
docker run --rm --env-file /etc/betlab/prod.env \
  registry.betlab.app/betlab-backend:${RELEASE_TAG} \
  php artisan migrate --force --isolated

# 4. Vérification intégrité pré-bascule (audit data_origin & config)
docker run --rm --env-file /etc/betlab/prod.env \
  registry.betlab.app/betlab-backend:${RELEASE_TAG} \
  sh -c "php artisan config:cache && php artisan route:cache && php artisan view:cache && php artisan event:cache"

# 5. Déploiement progressif (Rolling Update) des nœuds API PHP-FPM/Nginx
#    Node A mis à jour -> attente /api/v1/health HTTP 200 -> Node B mis à jour
./scripts/rolling-update-api.sh ${RELEASE_TAG}

# 6. Arrêt gracieux et redémarrage des Workers Queue (termine le job en cours avant reload)
php artisan queue:restart
./scripts/rolling-update-workers.sh ${RELEASE_TAG}

# 7. Mise à jour du conteneur Scheduler
./scripts/update-scheduler.sh ${RELEASE_TAG}

# 8. Smoke tests automatisés post-déploiement
./scripts/smoke-test-prod.sh
```

> **Mode maintenance exceptionnel** : uniquement si une migration lourde modifie une table financière critique (`bankrolls`, `bankroll_transactions`) avec verrouillage table : activer `php artisan down --retry=30`, drainer les workers (`queue:restart`), migrer, valider `betlab:audit-ledger`, puis `php artisan up`.

### 2.3 Déploiement Frontend Web (`web/`)
1. Build Vite en CI avec variables `VITE_*` de production : `npm ci && npm run build`.
2. Upload atomique des assets hashés (`dist/assets/*`) vers S3/CDN avec `Cache-Control: public, max-age=31536000, immutable`.
3. Upload de `dist/index.html` avec `Cache-Control: no-cache, no-store, must-revalidate`.
4. Invalidation CDN ciblée uniquement sur `/index.html`.

### 2.4 Déploiement Mobile (`mobile/` — Flutter)
1. Incrémentation `version: X.Y.Z+BUILD` dans `pubspec.yaml`.
2. Build signé en CI (Fastlane / Codemagic / GitHub Actions) :
   - Android : `flutter build appbundle --release --dart-define-from-file=config/prod.json` -> Google Play (Internal Testing -> Staged Rollout 10 % -> 50 % -> 100 %).
   - iOS : `flutter build ipa --release --dart-define-from-file=config/prod.json` -> TestFlight -> App Store.
3. Rétrocompatibilité API : le backend maintient la compatibilité `/api/v1/*` pendant au moins 2 versions mineures mobiles, et expose `min_supported_app_version` dans `GET /api/v1/health` (ou `/api/v1/meta`) pour inviter proprement à la mise à jour si une version critique est obsolète.

---

## 3. Procédure de Rollback Rapide (< 5 minutes)

En cas d'alerte critique post-déploiement (hausse taux 5xx > 1 %, échec smoke test, anomalie règlement/ledger, latence p95 > 2× SLA) :

1. **Rollback applicatif immédiat (API + Workers + Scheduler)** :
   ```bash
   ./scripts/rolling-update-api.sh ${PREVIOUS_RELEASE_TAG}
   php artisan queue:restart
   ./scripts/rolling-update-workers.sh ${PREVIOUS_RELEASE_TAG}
   ./scripts/update-scheduler.sh ${PREVIOUS_RELEASE_TAG}
   ```
2. **Rollback Web** : republier le `index.html` de la release précédente (les anciens bundles JS hashés restent présents sur le CDN pendant 7 jours).
3. **Base de données** :
   - Grâce au pattern *Expand & Contract*, la release `N-1` fonctionne sans nécessiter de `migrate:rollback` destructif.
   - Si une migration a altéré des données de manière non prévue : appliquer la procédure de restauration PITR décrite dans [sauvegarde-restauration.md](file:///c:/laragon/www/betbacktest/docs/deployment/sauvegarde-restauration.md).
4. **Post-mortem** : rédaction obligatoire d'un rapport d'incident (cause racine, chronologie, test de non-régression ajouté).

---

## 4. Healthchecks, Monitoring & Alerting

### 4.1 Endpoint Healthcheck (`GET /api/v1/health`)
Retourne HTTP `200 OK` (ou `503 Service Unavailable` si une dépendance critique est HS) :
```json
{
  "status": "ok",
  "app": "BETLAB",
  "version": "1.0.0",
  "timestamp_utc": "2026-06-15T12:00:00Z",
  "checks": {
    "database": "ok",
    "redis": "ok",
    "queue_heartbeat": "ok",
    "scheduler_heartbeat": "ok"
  }
}
```
*Note de sécurité : aucune information interne sensible (IP privée, version PHP exacte, nom de base SQL, variables d'env) n'est exposée publiquement sur `/api/v1/health`.*

### 4.2 Piles d'Observabilité
- **Queues & Workers** : **Laravel Horizon** (accès strictement protégé par rôle `admin` + IP/SSO) surveillant latence des files `critical`, `settlement`, `default`, `backtests` et `failed_jobs`.
- **Erreurs & Exceptions** : **Sentry** (Backend PHP, Web JS, Mobile Dart) avec regroupement par release SemVer et scrubbing PII.
- **Logs structurés** : JSON centralisés (Loki / Datadog / CloudWatch) incluant `request_id`, `user_id` (anonymisé/ID), `endpoint`, `duration_ms`, `status_code`.
- **Métriques système & métier** : Prometheus + Grafana (CPU, RAM, connexions MySQL, InnoDB lock wait, Redis hit rate, tickets réglés/min, backtests terminés/échoués).

### 4.3 Matrice d'Alerting

| Alerte | Condition de Déclenchement | Sévérité | Canal & Action |
| :--- | :--- | :---: | :--- |
| **API Indisponible** | `/api/v1/health` != 200 pendant 2 checks consécutifs (60 s) | **P0 (Critique)** | PagerDuty + Slack `#ops-alerts` (astreinte immédiate) |
| **Anomalie Intégrité Ledger** | `betlab:audit-ledger` (cron horaire) détecte `>= 1` écart | **P0 (Critique)** | PagerDuty + gel préventif du worker concerné |
| **Taux d'erreurs 5xx élevé** | `5xx > 1 %` sur fenêtre glissante de 5 minutes | **P1 (Haute)** | Slack + Email + évaluation Rollback |
| **Retard file `settlement`** | Job en attente `> 120 s` ou `failed_jobs > 5` en 10 min | **P1 (Haute)** | Slack `#ops-alerts` + vérification workers |
| **Saturation file `backtests`** | Queue depth `> 100` jobs pendant 15 min | **P2 (Moyenne)** | Slack `#ops-alerts` + scale-out workers backtests |
| **Échec Backup Quotidien** | Aucun backup validé depuis `> 26 heures` | **P1 (Haute)** | Slack + Email Ops |
| **Espace Disque / RAM MySQL** | Disque `> 80 %` ou `innodb_row_lock_time_avg > 200 ms` | **P2 (Moyenne)** | Slack `#ops-alerts` + investigation index/storage |
