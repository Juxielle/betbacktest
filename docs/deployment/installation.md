# Guide d'Installation & Mise en Route Locale — BETLAB

> **Environnement de référence observé** : Windows 10/11 (Laragon + Docker Desktop), PHP `8.3.16`, Composer `2.8.9`, Node.js `22.16.0`, npm `11.5.2`, Flutter `3.32.2`, Docker `29.5.3`.  
> Ce guide couvre l'installation complète sous **Windows (PowerShell / Laragon + Docker)** ainsi que les équivalents **Linux / macOS**.

---

## 1. Prérequis Système

| Outil | Version Minimale | Version de Référence Validée | Vérification |
| :--- | :--- | :--- | :--- |
| **PHP** (extensions `pdo_mysql`, `bcmath`, `mbstring`, `openssl`, `redis`, `intl`, `zip`) | `8.3.0` | `8.3.16` | `php -v` et `php -m` |
| **Composer** | `2.7+` | `2.8.9` | `composer -V` |
| **Node.js & npm** | `20 LTS` | `Node 22.16.0` / `npm 11.5.2` | `node -v ; npm -v` |
| **Flutter & Dart SDK** | `3.32.0+` | `Flutter 3.32.2` | `flutter doctor` |
| **Docker & Docker Compose** | `24+` (Compose v2) | `Docker 29.5.3` | `docker -v ; docker compose version` |
| **Git** | `2.40+` | `2.45+` | `git --version` |

> **Extension PHP obligatoire** : l'extension **`bcmath`** est **indispensable** pour tous les calculs financiers virtuels (`DECIMAL(15,2)` / `DECIMAL(10,4)`). Vérifier sa présence via `php -m | Select-String bcmath` (Windows) ou `php -m | grep bcmath` (Linux/macOS).

---

## 2. Structure du Monorepo

```text
c:\laragon\www\betbacktest\
├── backend/                  # API Laravel 12 (PHP 8.3, Sanctum, Queues, Scheduler)
├── web/                      # SPA React + TypeScript + Vite + Tailwind + Recharts
├── mobile/                   # Application Flutter (Riverpod, Dio, Drift SQLite)
├── infrastructure/
│   └── docker/               # docker-compose.yml (MySQL 8, Redis, PHP-FPM, Nginx, Worker, Scheduler)
└── docs/                     # Spécifications complètes (architecture, DB, API, tests, déploiement)
```

---

## 3. Étape 1 — Infrastructure Docker (MySQL 8 + Redis 7 + Mailpit)

### 3.1 Démarrage de la stack de base (Mode hybride Laragon + Docker recommandé en dev)
Sous Windows avec Laragon, vous pouvez exécuter MySQL 8 et Redis dans Docker (pour garantir exactement MySQL 8.0 + base de test `betlab_testing`) tout en lançant PHP/Node/Flutter nativement, **ou** lancer l'intégralité du backend en conteneurs.

**Windows (PowerShell)** :
```powershell
cd c:\laragon\www\betbacktest\infrastructure\docker
Copy-Item .env.docker.example .env
# Démarrer uniquement les services de données (MySQL 8 + MySQL Test + Redis + Mailpit)
docker compose up -d mysql mysql_test redis mailpit

# Vérifier la santé des conteneurs
docker compose ps
```

**Linux / macOS (Bash)** :
```bash
cd /path/to/betbacktest/infrastructure/docker
cp .env.docker.example .env
docker compose up -d mysql mysql_test redis mailpit
docker compose ps
```

### 3.2 Mode 100 % Docker (incluant Nginx, PHP-FPM, Queue Worker et Scheduler)
```powershell
cd c:\laragon\www\betbacktest\infrastructure\docker
docker compose --profile full up -d --build
```

| Service Docker | Port Hôte par défaut | Usage |
| :--- | :---: | :--- |
| `mysql` | `3306` (ou `3307` si MySQL Laragon actif) | Base principale `betlab` |
| `mysql_test` | `3308` | Base dédiée tests automatisés `betlab_testing` (`tmpfs`) |
| `redis` | `6379` | Cache, Queues, Rate Limiting, Locks |
| `mailpit` | `8025` (UI) / `1025` (SMTP) | Capture des emails de développement |
| `nginx` *(profile full)* | `8000` | Reverse proxy API `/api/v1/*` |

> **Attention conflit de port Laragon** : si le service MySQL natif de Laragon occupe déjà le port `3306`, configurez `DB_PORT=3307` dans `backend/.env` et mappez `3307:3306` dans `infrastructure/docker/.env`.

---

## 4. Étape 2 — Installation du Backend (`backend/` — Laravel 12)

### Windows (PowerShell)
```powershell
cd c:\laragon\www\betbacktest\backend

# 1. Installer les dépendances PHP
composer install

# 2. Initialiser le fichier d'environnement
Copy-Item .env.example .env

# 3. Générer la clé applicative
php artisan key:generate

# 4. Exécuter les migrations et les seeders de développement (marqués synthetic_dev)
php artisan migrate:fresh --seed

# 5. Vérifier l'installation et lancer la suite de tests
php artisan test
```

### Linux / macOS
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed
php artisan test
```

### Comptes & données créés par le seeder de développement (`APP_ENV=local` uniquement)
Le seeder `DatabaseSeeder` (en environnement `local`) crée :
- Les référentiels de plans (`free`, `pro`, `premium`), rôles (`user`, `analyst`, `admin`, `super_admin`) et sports.
- Un **compte administrateur de développement** (identifiants affichés en console et configurables via `BETLAB_DEV_ADMIN_EMAIL` / `BETLAB_DEV_ADMIN_PASSWORD` dans `.env` local uniquement).
- Des comptes démo (`free@betlab.local`, `pro@betlab.local`, `premium@betlab.local`) avec bankrolls virtuelles pré-alimentées.
- Un jeu de matchs et de snapshots de cotes explicitement marqués **`data_origin = 'synthetic_dev'`**.

### Lancement des processus Backend en local (3 terminaux si hors Docker `full`)
```powershell
# Terminal 1 : Serveur API HTTP
cd c:\laragon\www\betbacktest\backend
php artisan serve --host=127.0.0.1 --port=8000

# Terminal 2 : Worker de files (priorité : critical > settlement > default > backtests)
php artisan queue:work redis --queue=critical,settlement,default,backtests --tries=3 --timeout=120

# Terminal 3 : Planificateur (Scheduler)
php artisan schedule:work
```

Vérification rapide : `Invoke-RestMethod http://127.0.0.1:8000/api/v1/health` doit retourner `{"status":"ok","app":"BETLAB",...}`.

---

## 5. Étape 3 — Installation du Frontend Web (`web/` — React / TypeScript / Vite)

```powershell
cd c:\laragon\www\betbacktest\web

# 1. Installer les dépendances Node
npm ci

# 2. Configurer l'environnement Web
Copy-Item .env.example .env.local
# Vérifier VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1 et VITE_APP_NAME=BETLAB

# 3. Vérifier le typage TypeScript strict et les tests unitaires
npm run typecheck
npm run test:ci

# 4. Démarrer le serveur de développement Vite (http://localhost:5173)
npm run dev
```

---

## 6. Étape 4 — Installation de l'Application Mobile (`mobile/` — Flutter 3.32+)

```powershell
cd c:\laragon\www\betbacktest\mobile

# 1. Vérifier l'environnement Flutter
flutter doctor -v

# 2. Récupérer les packages Dart
flutter pub get

# 3. Générer le code (Drift SQLite, Freezed, Riverpod, JSON serialization)
dart run build_runner build --delete-conflicting-outputs

# 4. Vérifier l'analyse statique et les tests
dart analyze --fatal-infos
flutter test

# 5. Lancer sur émulateur Android (10.0.2.2 pointe vers localhost hôte)
flutter run --dart-define=BETLAB_APP_NAME=BETLAB --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1
```

> **Note réseau Mobile -> Backend local** :
> - Émulateur Android : utiliser `http://10.0.2.2:8000/api/v1`.
> - Simulateur iOS (macOS) : utiliser `http://127.0.0.1:8000/api/v1`.
> - Appareil physique sur le même Wi-Fi : utiliser l'IP locale LAN (ex. `http://192.168.1.42:8000/api/v1`) et démarrer Laravel avec `--host=0.0.0.0`.

---

## 7. Dépannage Rapide (Troubleshooting)

| Symptôme | Cause Probable | Résolution |
| :--- | :--- | :--- |
| `Call to undefined function bcadd()` | Extension PHP `bcmath` désactivée | Activer `extension=bcmath` dans `php.ini` (Laragon : Menu -> PHP -> Extensions) |
| `SQLSTATE[HY000] [2002] Connection refused` | MySQL Docker non démarré ou port différent | Vérifier `docker compose ps` et aligner `DB_PORT` dans `backend/.env` |
| Erreur CORS depuis `http://localhost:5173` | `FRONTEND_URL` ou `CORS_ALLOWED_ORIGINS` non aligné | Définir `CORS_ALLOWED_ORIGINS=http://localhost:5173` et exécuter `php artisan config:clear` |
| Échec des tests de concurrence (`TC-028`) | Tests lancés sur SQLite au lieu de MySQL 8 | Vérifier `phpunit.xml` / `.env.testing` : `DB_CONNECTION=mysql`, `DB_DATABASE=betlab_testing`, `DB_PORT=3308` |
| `build_runner` échoue dans `mobile/` | Fichiers générés obsolètes | Exécuter `flutter clean ; flutter pub get ; dart run build_runner build --delete-conflicting-outputs` |
