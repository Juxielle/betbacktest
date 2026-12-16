# Architecture des Environnements & Topologie Infrastructure — BETLAB

> **Plateforme** : BETLAB (`BETLAB_APP_NAME=BETLAB`) — SaaS de backtesting quantitatif et simulation virtuelle (zéro argent réel).  
> **Objectif** : Définir la matrice des environnements (`local`, `testing/ci`, `staging`, `production`), l'isolation des secrets, les garde-fous de données (`synthetic_dev`) et le dimensionnement des composants.

---

## 1. Matrice des Environnements

| Critère | `local` (Dev) | `testing` (CI/CD) | `staging` (Pré-production) | `production` |
| :--- | :--- | :--- | :--- | :--- |
| **`APP_ENV`** | `local` | `testing` | `staging` | `production` |
| **`APP_DEBUG`** | `true` | `true` | `false` | **`false` (obligatoire)** |
| **Origine données autorisée** | `synthetic_dev`, `verified_historical` | `synthetic_dev` (fixtures), `verified_historical` | `verified_historical`, `live_provider` (sandbox) | **`verified_historical`, `live_provider` uniquement** |
| **Seeders `synthetic_dev`** | Autorisé (dev admin + datasets) | Autorisé (fixtures déterministes) | Sur opt-in isolé uniquement | **BLOQUÉ (`RuntimeException` hard-block)** |
| **Base de données** | MySQL 8.0 (Docker ou Laragon) | MySQL 8.0 Docker (`tmpfs`) | MySQL 8.0 managé (1 instance) | MySQL 8.0 managé Multi-AZ (Primary + Read Replica) |
| **Cache & Queues** | Redis 7 Docker | Redis 7 Docker | Redis 7 dédié | Redis 7 managé (persistance AOF + RDB) |
| **Paiements SaaS** | Mode `sandbox` / Mock | Mock / Fake Webhooks | Mode `sandbox` (Stripe/Paystack/Flutterwave) | Mode `live` (abonnements logiciels uniquement) |
| **Emails** | Mailpit / Log | `Mail::fake()` | SMTP Sandbox (interception) | SES / Postmark / Mailgun (SPF/DKIM/DMARC) |
| **TLS / HTTPS** | Optionnel (`localhost`) | N/A | Obligatoire (Let's Encrypt / ACM) | **Obligatoire TLS 1.3 + HSTS** |
| **Sauvegardes** | Aucune | Aucune | Quotidienne (7 jours) | Quotidienne + Binlog PITR (30 j) + Off-site |

---

## 2. Topologie Infrastructure de Production

```mermaid
flowchart TB
    subgraph CLIENTS["Clients Utilisateurs"]
        WEB_U["Navigateur Web (SPA React)"]
        MOB_U["App Mobile (Flutter iOS / Android)"]
    end

    subgraph EDGE["Couche Edge & CDN"]
        CDN["CDN / WAF (TLS 1.3, Rate Limit Edge, Assets Web statiques)"]
        LB["Load Balancer HTTPS (Healthcheck /api/v1/health)"]
    end

    subgraph APP_CLUSTER["Cluster Applicatif Backend (Docker / Containers)"]
        NGINX["Nginx Reverse Proxy"]
        PHP1["PHP-FPM 8.3 Node A (API /api/v1)"]
        PHP2["PHP-FPM 8.3 Node B (API /api/v1)"]
        W_CRIT["Workers Queue critical & settlement (x2-4)"]
        W_BACK["Workers Queue backtests (x2-6, isolés)"]
        SCHED["Laravel Scheduler (Cron 1 min + Lock Redis)"]
    end

    subgraph DATA["Couche Persistance & Cache"]
        MYSQL_P["MySQL 8.0 Primary (InnoDB, DECIMAL, Binlog PITR)"]
        MYSQL_R["MySQL 8.0 Read Replica (Analytics & Exports)"]
        REDIS["Redis 7 (Cache, Sessions, Queues, Locks, Rate Limit)"]
        OBJ["Stockage Objet S3-Compatible (Backups chiffrés, Exports CSV/PDF)"]
    end

    subgraph OBS["Observabilité & Alerting"]
        MON["Logs Structurés JSON + Sentry + Horizon + Métriques"]
    end

    WEB_U --> CDN
    MOB_U --> LB
    CDN --> LB
    LB --> NGINX
    NGINX --> PHP1
    NGINX --> PHP2
    PHP1 --> MYSQL_P
    PHP2 --> MYSQL_P
    PHP1 --> REDIS
    PHP2 --> REDIS
    W_CRIT --> MYSQL_P
    W_CRIT --> REDIS
    W_BACK --> MYSQL_R
    W_BACK --> MYSQL_P
    W_BACK --> REDIS
    SCHED --> REDIS
    MYSQL_P -.-> MYSQL_R
    MYSQL_P -.-> OBJ
    PHP1 -.-> MON
    W_CRIT -.-> MON
    W_BACK -.-> MON
```

---

## 3. Séparation & Gouvernance des Secrets

1. **Zéro secret dans Git** : les fichiers `.env`, clés privées, certificats `.pem`, `google-services.json` de production et clés API fournisseurs sont strictement listés dans `.gitignore`. Seul `.env.example` (contenant des placeholders vides ou non sensibles) est versionné.
2. **Gestionnaire de secrets par environnement** :
   - `local` : fichier `.env` local sur le poste développeur.
   - `testing/ci` : secrets chiffrés GitHub Actions / GitLab CI injectés à la volée.
   - `staging` & `production` : gestionnaire de secrets dédié (AWS Secrets Manager, HashiCorp Vault ou Doppler), monté en variables d'environnement au démarrage des conteneurs.
3. **Isolation stricte des clés** :
   - `APP_KEY` différent et unique par environnement.
   - Les clés Stripe/Paystack/Flutterwave de `production` ne sont **jamais** accessibles depuis `staging` ou `local`.
   - Les comptes administrateurs de développement générés par seeder ne sont **jamais** déployés en production ; l'administrateur initial de production est créé via commande CLI sécurisée dédiée (`php artisan betlab:create-admin`) avec mot de passe fort et 2FA.

---

## 4. Garde-Fous Anti-Contamination (`synthetic_dev`)

Afin de préserver l'intégrité scientifique de la plateforme BETLAB :
- **Blocage applicatif** : `AppServiceProvider` et tous les seeders synthétiques vérifient `app()->environment('production')` et lèvent une `RuntimeException` bloquante avant toute écriture.
- **Cloisonnement par `data_origin`** : en production, la variable `BETLAB_ALLOW_SYNTHETIC_DATA=false` est forcée. Les contrôleurs et services de backtesting filtrent par défaut `data_origin IN ('verified_historical', 'live_provider')`.
- **Contrôle de santé** : une commande d'audit `php artisan betlab:audit-data-origin` vérifie périodiquement en production qu'il existe exactement `0` ligne `synthetic_dev` dans `matches` et `odds_snapshots`.

---

## 5. Dimensionnement Recommandé par Palier

| Composant | Local (Docker Compose) | Staging | Production Initiale (< 10k MAU) | Production Croissance (50k+ MAU) |
| :--- | :--- | :--- | :--- | :--- |
| **API PHP-FPM + Nginx** | 1 conteneur (1 vCPU, 512 Mo) | 1 instance (2 vCPU, 2 Go) | 2 instances (2 vCPU, 4 Go chacune) | Auto-scaling 3–8 instances |
| **Workers `settlement` + `default`** | 1 worker | 2 workers | 4 workers dédiés (2 Go RAM) | 8+ workers (Horizon auto-balance) |
| **Workers `backtests`** | 1 worker | 2 workers | 4 workers isolés (4 vCPU, 4 Go) | Pool élastique 6–16 workers |
| **Scheduler** | 1 conteneur (`schedule:work`) | 1 conteneur (`onOneServer()`) | 1 instance dédiée + lock Redis | 1 instance dédiée + lock Redis |
| **MySQL 8.0 (InnoDB)** | 1 conteneur (1 Go RAM) | 2 vCPU, 4 Go RAM, 50 Go SSD | 4 vCPU, 16 Go RAM, 200 Go NVMe + Replica | 8 vCPU, 32 Go RAM, NVMe IOPS provisionnés |
| **Redis 7** | 1 conteneur (256 Mo) | 1 Go RAM | 4 Go RAM (AOF + eviction `noeviction` sur queue) | 8+ Go RAM (séparation instance Cache vs Queue) |

> **Point critique Redis** : l'instance Redis hébergeant les files de jobs (`queues`) doit impérativement utiliser la politique `maxmemory-policy noeviction` afin qu'aucun job `SettleMatchTicketsJob` ou `RunBacktestJob` ne soit jamais évincé silencieusement de la mémoire.
