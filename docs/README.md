# Documentation Technique & Fonctionnelle — BETLAB

> **Plateforme** : BETLAB (`BETLAB_APP_NAME=BETLAB`) — SaaS de backtesting quantitatif et de simulation virtuelle de paris sportifs (**zéro argent réel**, aucun dépôt, retrait ni gain monétaire réel).  
> **Statut Phase 1 (Conception & Spécification)** : **Validée** — Socle documentaire complet (54 fichiers, 49 diagrammes Mermaid).  
> **Statut Phase 2 (Initialisation)** : **Terminée** — `backend/` (PHP 8.3.16, Laravel 13.47, Sanctum 4.5, Predis, L5-Swagger, Larastan 3, Pint, MySQL 8.4 + Redis), `web/` (React 19, TypeScript strict, Vite 8, Tailwind v4, TanStack Query, Zustand, Recharts, RHF/Zod, Vitest), `mobile/` (Flutter 3.32.2, Riverpod, Dio, Drift/SQLite, Secure Storage, Workmanager), `infrastructure/docker/`.  
> **Statut Phase 3 (Backend)** : **En cours** — Modules 1 à 3 (Identity, RBAC, Subscriptions & Quotas).

---

## Principes Canoniques Transverses

Toute implémentation Backend (`Laravel 12`), Web (`React/TS`) et Mobile (`Flutter`) doit respecter sans exception les invariants suivants :
- **Zéro argent réel** : simulation 100 % virtuelle ; la facturation concerne uniquement l'abonnement logiciel SaaS (`Gratuit`, `Starter`, `Pro`, `Premium`).
- **Précision mathématique stricte** : `DECIMAL(15,2)` pour les montants et soldes, `DECIMAL(10,4)` pour les cotes et taux (`bcmath` côté PHP). **Interdiction stricte du type `FLOAT`**.
- **Horodatage UTC** : persistance et échanges JSON au format ISO 8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`).
- **Traçabilité des données (`data_origin`)** : distinction obligatoire entre `verified_historical`, `live_provider`, `synthetic_dev` (bloqué en production) et `unavailable`.
- **Séparation RBAC vs Abonnement** : les rôles RBAC (`visitor`, `user`, `admin`, `super_admin`) sont indépendants des offres SaaS configurables en base (`free`, `starter`, `pro`, `premium`) ; toute restriction est vérifiée **côté serveur** (`403 PLAN_UPGRADE_REQUIRED` / `FORBIDDEN_ROLE`).
- **Intégrité transactionnelle & Idempotence** : `SELECT ... FOR UPDATE` sur les bankrolls et `client_uuid` / `Idempotency-Key` sur la synchronisation mobile.

---

## Index Général par Domaine

### 1. Métier & Produit (`docs/business/` — 13 documents)
Définition fonctionnelle, positionnement, acteurs, tarification SaaS, gestion de bankroll virtuelle, règles de gestion, backtesting et gamification.
- [vision-produit.md](business/vision-produit.md) — Vision produit, positionnement non-gambling, conformité et configuration centralisée
- [acteurs-et-roles.md](business/acteurs-et-roles.md) — Les 7 profils acteurs, séparation RBAC × Abonnements et matrice des capacités
- [cas-utilisation.md](business/cas-utilisation.md) — Catalogue complet des cas d'utilisation (`UC-001` à `UC-046`)
- [regles-gestion.md](business/regles-gestion.md) — Registre maître des règles de gestion (`RG-001` à `RG-064`)
- [abonnement-et-tarification.md](business/abonnement-et-tarification.md) — Offres SaaS configurables `Gratuit` / `Starter` (4,99 €) / `Pro` (9,99 €) / `Premium` (19,99 €), quotas, facturation et `PaymentGatewayInterface`
- [gestion-bankroll.md](business/gestion-bankroll.md) — Portefeuilles virtuels (`EUR`/`XAF`/`USD`), 6 méthodes de mise, ledger immuable et verrouillage concurrentiel
- [simulation-paris.md](business/simulation-paris.md) — Tickets simples/combinés, cycle de vie, snapshot de cotes, `void`/remboursement et règlement
- [gestion-strategies.md](business/gestion-strategies.md) — Stratégies à conditions structurées `AND`/`OR`, comparaison sans biais et versionnement
- [backtesting.md](business/backtesting.md) — Moteur chronologique en 12 étapes, garde-fous anti-biais (Point-in-Time, Walk-Forward) et exécution asynchrone
- [calcul-indicateurs.md](business/calcul-indicateurs.md) — Formules mathématiques normées (Taux de réussite, Yield, ROI, Max Drawdown, séries) + jeu de test numérique
- [challenges-et-classements.md](business/challenges-et-classements.md) — Challenges hebdomadaires/mensuels équitables, badges, niveaux et zéro dotation monétaire V1
- [notifications.md](business/notifications.md) — Catalogue événementiel Laravel Notifications (In-App, Email, Push), préférences et i18n
- [gestion-donnees-sportives.md](business/gestion-donnees-sportives.md) — Extensibilité multi-sports, 9 marchés Football initiaux, interfaces fournisseurs agnostiques et `data_origin`

### 2. Architecture Logicielle (`docs/architecture/`)
Conception technique globale, découpage modulaire, architecture client Web/Mobile, stratégie Offline-First et décisions d'architecture (ADR).
- [architecture-globale.md](architecture/architecture-globale.md) — Vue d'ensemble du système, flux et composants
- [architecture-backend.md](architecture/architecture-backend.md) — Architecture Laravel 12, couches domaine, queues et scheduler
- [architecture-web.md](architecture/architecture-web.md) — Architecture SPA React, TypeScript strict, TanStack Query, Zustand, Recharts
- [architecture-mobile.md](architecture/architecture-mobile.md) — Architecture Flutter 3.32+, Riverpod, Dio, Drift SQLite
- [architecture-offline-first.md](architecture/architecture-offline-first.md) — Conception Offline-First, cache local et queue locale
- [architecture-synchronisation.md](architecture/architecture-synchronisation.md) — Protocole de sync batch/delta, résolution de conflits et idempotence
- [conventions-developpement.md](architecture/conventions-developpement.md) — Standards de code (Pint, Larastan L8, ESLint/TSC, Dart Analyze)
- [decisions-architecture.md](architecture/decisions-architecture.md) — Journal des décisions d'architecture (ADR)

### 3. Base de Données (`docs/database/` — 4 documents)
Modélisation relationnelle MySQL 8.0 InnoDB, dictionnaire de données exhaustif, précision `DECIMAL`, indexation et conventions de migrations.
- [modele-conceptuel.md](database/modele-conceptuel.md) — Modèle conceptuel (MCD) des 62 entités et diagrammes ER par domaine
- [modele-logique.md](database/modele-logique.md) — Modèle logique / physique MySQL 8 (`DECIMAL`, UTC, index, contraintes, partitionnement)
- [dictionnaire-donnees.md](database/dictionnaire-donnees.md) — Dictionnaire exhaustif des 62 tables, colonnes, contraintes et énumérations canoniques
- [conventions-migrations.md](database/conventions-migrations.md) — Ordre DAG de migrations, conventions de nommage, Expand & Contract et séparation `CoreSeeder` / `SyntheticDevSeeder`

### 4. Spécification API REST (`docs/api/`)
Contrat d'interface `/api/v1/*` partagé par les clients Web, Mobile et les intégrations.
- [conventions-api.md](api/conventions-api.md) — Versioning `/api/v1`, pagination curseur, format UTC, headers d'idempotence
- [authentification.md](api/authentification.md) — Sanctum, cycle de vie des tokens, sécurité SPA/Mobile
- [endpoints.md](api/endpoints.md) — Catalogue exhaustif des endpoints REST et exemples JSON
- [erreurs-api.md](api/erreurs-api.md) — Enveloppe d'erreur normée et codes métier (`INSUFFICIENT_VIRTUAL_BALANCE`, `PLAN_UPGRADE_REQUIRED`, etc.)
- [openapi.md](api/openapi.md) — Spécification OpenAPI 3.1 et génération de contrats

### 5. Workflows Métier (`docs/workflows/` — 8 documents)
Orchestration détaillée pas-à-pas des processus critiques et diagrammes de séquence.
- [inscription-utilisateur.md](workflows/inscription-utilisateur.md) — Parcours inscription, onboarding et création du portefeuille virtuel initial
- [souscription-abonnement.md](workflows/souscription-abonnement.md) — Parcours souscription SaaS, coupons, webhooks vérifiés et facturation
- [simulation-ticket.md](workflows/simulation-ticket.md) — Validation de ticket virtuel, verrouillage bankroll et immutabilité des cotes
- [reglement-ticket.md](workflows/reglement-ticket.md) — Règlement automatique (`won`/`lost`/`refunded`), combinés, ledger et re-règlement admin audité
- [creation-strategie.md](workflows/creation-strategie.md) — Conception de stratégie à conditions structurées `AND`/`OR` et versionnement
- [execution-backtest.md](workflows/execution-backtest.md) — Exécution asynchrone chronologique en 12 étapes, anti-biais et génération de rapport
- [synchronisation-mobile.md](workflows/synchronisation-mobile.md) — Synchronisation Offline-First batch push / delta pull, idempotence et résolution de conflits
- [gestion-donnees-sportives.md](workflows/gestion-donnees-sportives.md) — Import asynchrone multi-fournisseurs, contrôle de quotas, déduplication et `data_origin`

### 6. Sécurité & Conformité (`docs/security/`)
Modèle de menaces, séparation RBAC/abonnements, sessions, confidentialité et conformité non-gambling.
- [politique-securite.md](security/politique-securite.md) — Politique globale de sécurité applicative (OWASP API Top 10)
- [gestion-permissions.md](security/gestion-permissions.md) — Matrice RBAC vs Plans d'abonnement et contrôle d'accès serveur
- [gestion-sessions.md](security/gestion-sessions.md) — Tokens Sanctum, `flutter_secure_storage`, révocation et rate limiting
- [protection-donnees.md](security/protection-donnees.md) — RGPD, chiffrement, anonymisation, traçabilité `data_origin` et audit logs

### 7. Tests & Assurance Qualité (`docs/testing/`)
Pyramide de tests, couverture des **14 scénarios métier critiques obligatoires**, intégration et tests de charge.
- [strategie-tests.md](testing/strategie-tests.md) — Pyramide QA Backend/Web/Mobile, MySQL 8 test DB, `SyntheticTestDataset` et CI Gates
- [cas-tests-metier.md](testing/cas-tests-metier.md) — **32 cas de tests formels (`TC-001` à `TC-032`)** couvrant les 14 scénarios critiques obligatoires avec tables de vérification numérique exacte
- [tests-integration.md](testing/tests-integration.md) — Plan d'intégration API `/api/v1/*`, Web (Vitest/RTL/MSW/Playwright) et Mobile (Drift/Dio)
- [tests-performance.md](testing/tests-performance.md) — SLAs/SLOs, scénarios de charge `k6`, benchmarks `EXPLAIN ANALYZE`, prévention N+1 et cache Redis

### 8. Déploiement & Exploitation (`docs/deployment/`)
Topologie des environnements, installation locale Windows (Laragon/Docker) & Linux/macOS, configuration `.env`, sauvegardes PITR et runbook CI/CD.
- [environnements.md](deployment/environnements.md) — Matrice `local`/`testing`/`staging`/`production`, topologie, secrets et hard-block `synthetic_dev`
- [installation.md](deployment/installation.md) — Guide d'installation complet (Docker Compose, Laravel 12, React Vite, Flutter)
- [configuration.md](deployment/configuration.md) — Référence exhaustive `.env` Backend, Web et Mobile + politique zéro fuite de secrets
- [sauvegarde-restauration.md](deployment/sauvegarde-restauration.md) — Backups MySQL 8 (`mysqldump` + Binlogs PITR), Redis AOF, RPO/RTO et audit ledger post-restauration
- [procedures-deploiement.md](deployment/procedures-deploiement.md) — Pipeline CI/CD, déploiement Zero-Downtime, rollback `< 5 min`, `/api/v1/health`, monitoring & alerting

### 9. Catalogue Consolidé des Diagrammes (`docs/diagrams/`)
- [diagrams/README.md](diagrams/README.md) — Les **5 diagrammes normatifs consolidés** en Mermaid :
  1. Architecture globale (`flowchart TB`)
  2. Cas d'utilisation (`flowchart LR`)
  3. Classes métier clés (`classDiagram`)
  4. Séquences métier critiques : Simulation/Settlement, Backtesting Anti-Biais, Sync Mobile Offline (`sequenceDiagram`)
  5. Modèle Entité-Association global (`erDiagram`)

---

## Navigation Rapide par Profil

| Profil | Documents Prioritaires |
| :--- | :--- |
| **Architecte / Tech Lead** | [diagrams/README.md](diagrams/README.md) · [architecture/architecture-globale.md](architecture/architecture-globale.md) · [architecture/decisions-architecture.md](architecture/decisions-architecture.md) |
| **Développeur Backend** | [deployment/installation.md](deployment/installation.md) · [api/endpoints.md](api/endpoints.md) · [testing/cas-tests-metier.md](testing/cas-tests-metier.md) · [security/gestion-permissions.md](security/gestion-permissions.md) |
| **Développeur Web / Mobile** | [architecture/architecture-web.md](architecture/architecture-web.md) · [architecture/architecture-mobile.md](architecture/architecture-mobile.md) · [architecture/architecture-synchronisation.md](architecture/architecture-synchronisation.md) · [api/erreurs-api.md](api/erreurs-api.md) |
| **QA / Test Engineer** | [testing/strategie-tests.md](testing/strategie-tests.md) · [testing/cas-tests-metier.md](testing/cas-tests-metier.md) · [testing/tests-integration.md](testing/tests-integration.md) · [testing/tests-performance.md](testing/tests-performance.md) |
| **DevOps / SRE** | [deployment/environnements.md](deployment/environnements.md) · [deployment/configuration.md](deployment/configuration.md) · [deployment/sauvegarde-restauration.md](deployment/sauvegarde-restauration.md) · [deployment/procedures-deploiement.md](deployment/procedures-deploiement.md) |
