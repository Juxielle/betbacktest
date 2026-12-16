# Acteurs et Rôles — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : `Identity`, `Subscription`, `Administration`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Principe architectural : séparation RBAC et Niveau d'Abonnement

Une erreur classique dans les plateformes SaaS consiste à mélanger les **rôles de sécurité (RBAC)** et les **niveaux commerciaux (Subscription Tiers)** dans une même table ou une même colonne `role`. BETLAB impose une **séparation stricte** entre ces deux axes :

1. **Axe Sécurité / RBAC (Spatie Laravel Permission ou équivalent natif)** : Définit *qui* est l'utilisateur dans le système et quelles opérations administratives ou applicatives il a le droit d'invoquer (`visitor`, `user`, `admin`, `super_admin`).
2. **Axe Commercial / Abonnement (Tables `plans`, `plan_features`, `subscriptions`)** : Définit *quelles fonctionnalités produit* et *quels quotas quantitatifs* sont débloqués pour un utilisateur authentifié (`free`, `starter`, `pro`, `premium`), intégralement configurables en base de données sans jamais être codés en dur.

### Règle de calcul des capacités effectives

$$\text{Capacités Effectives}(u) = \text{Permissions RBAC}(u) \;\cap\; \text{Fonctionnalités \& Quotas du Plan Actif}(u)$$

- Cette intersection est **systématiquement évaluée côté serveur** (Policies Laravel, Middlewares de vérification de plan et Services de quotas) avant toute exécution métier.
- Le frontend Web (React) et l'application Mobile (Flutter) reçoivent un résumé des capacités (`capabilities` + `quotas_usage`) uniquement pour adapter l'interface (affichage de badges d'upgrade, masquage contextuel), **jamais comme barrière de sécurité**.
- Les comptes `admin` et `super_admin` disposent de permissions d'administration dédiées indépendantes des abonnements commerciaux ; pour utiliser les outils d'analyse en tant qu'utilisateur final, un administrateur peut recevoir un plan attribué ou une dérogation interne auditée.

```mermaid
flowchart LR
    Req["Requête API (/api/v1/...)"] --> Auth["Authentification Sanctum"]
    Auth --> RBAC["Contrôle RBAC (Role & Permission)"]
    RBAC --> Plan["Résolution Plan Actif (DB plans + plan_features)"]
    Plan --> Quota["Contrôle Quota & Rate Limit"]
    Quota --> Allow["Exécution Contrôleur / Service"]
    RBAC -- "Refus (403)" --> Deny1["403 Forbidden (RBAC)"]
    Plan -- "Fonctionnalité absente (403)" --> Deny2["403 Feature Not Included (Upgrade)"]
    Quota -- "Plafond atteint (429 / 403)" --> Deny3["403/429 Quota Exceeded"]
```

---

## 2. Les 7 profils acteurs métier

Bien que le modèle technique repose sur **4 rôles RBAC** et **4 niveaux d'abonnement**, les spécifications métier distinguent **7 profils acteurs** combinant ces deux dimensions :

| # | Acteur métier | Rôle RBAC | Plan d'abonnement actif | Description synthétique |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **Visiteur** | `visitor` (non authentifié) | Aucun | Utilisateur anonyme découvrant la plateforme, les tarifs, la documentation pédagogique et les pages publiques. |
| 2 | **Utilisateur Gratuit** | `user` | `free` (0,00 €/mois) | Utilisateur inscrit accédant à l'entraînement virtuel de base, 1 portefeuille, simulations et backtests limités. |
| 3 | **Utilisateur Starter** | `user` | `starter` (4,99 €/mois) | Utilisateur régulier disposant de plusieurs portefeuilles, d'un historique étendu et de plus de stratégies/backtests. |
| 4 | **Utilisateur Pro** | `user` | `pro` (9,99 €/mois) | Analyste avancé accédant au *train/validation split*, comparateur de stratégies, export CSV/PDF et quotas élevés. |
| 5 | **Utilisateur Premium** | `user` | `premium` (19,99 €/mois) | Utilisateur intensif accédant au *walk-forward*, profondeur historique maximale, quotas prioritaires et analytique complète. |
| 6 | **Admin** | `admin` | N/A (interne) | Opérateur plateforme gérant les données sportives, le support, la modération, les challenges et les re-règlements audités. |
| 7 | **Super Admin** | `super_admin` | N/A (interne) | Gouvernance suprême : gestion des rôles `admin`, configuration des plans/tarifs, clés fournisseurs, audit de sécurité et maintenance globale. |

---

## 3. Description détaillée des rôles RBAC

### 3.1 `visitor` (Visiteur / Guest)
- **Périmètre** : Accès lecture seule aux endpoints publics (`/api/v1/config/public`, `/api/v1/plans`, pages marketing, mentions légales, démonstrations publiques anonymisées si activées).
- **Actions autorisées** : Inscription, connexion, demande de réinitialisation de mot de passe, consultation de la grille tarifaire et des règles de non-gambling.
- **Restrictions** : Aucune création de portefeuille, aucun ticket, aucun backtest, aucun accès aux données utilisateur.

### 3.2 `user` (Utilisateur authentifié de base)
- **Périmètre** : Accès isolé exclusivement à ses propres ressources (portefeuilles, tickets, stratégies, backtests, notifications, factures) + ressources partagées en lecture (matchs, cotes, classements publics des challenges).
- **Garantie d'isolation (Tenant/Owner Isolation)** : Toute Policy Laravel vérifie systématiquement `$resource->user_id === $user->id`. L'utilisation d'identifiants `UUID` empêche l'énumération séquentielle.
- **Évolution dynamique** : Un `user` change automatiquement de capacités métier dès que son abonnement passe de `free` à `starter`, `pro` ou `premium` (ou rétrograde en cas d'expiration), **sans modification de son rôle RBAC**.

### 3.3 `admin` (Administrateur opérationnel)
- **Périmètre** : Console d'administration (`/admin` et endpoints `/api/v1/admin/*`).
- **Responsabilités** :
  - Gestion et contrôle qualité des compétitions, équipes, matchs, résultats et flux de cotes (`Sports`, `Odds`).
  - Lancement manuel de synchronisations fournisseurs et gestion des statuts `data_origin`.
  - Supervision des règlements de tickets et exécution de re-règlements exceptionnels (avec motif obligatoire et journalisation dans `ticket_settlements` et `audit_logs`).
  - Création, publication et clôture des challenges hebdomadaires/mensuels et gestion des badges.
  - Consultation des comptes utilisateurs (lecture, suspension motivée, réinitialisation de session) et support client.
  - Supervision des files d'attente de backtesting (annulation de jobs bloqués, diagnostic d'erreurs).
- **Restrictions** : Ne peut pas promouvoir/révoquer un `super_admin`, ne peut pas modifier les secrets de passerelles de paiement ni supprimer ou altérer les enregistrements immuables de `audit_logs` ou `portfolio_transactions`.

### 3.4 `super_admin` (Super Administrateur)
- **Périmètre** : Intégralité des permissions `admin` + gouvernance critique de la plateforme.
- **Responsabilités exclusives** :
  - Création, modification et révocation des comptes `admin` et des matrices RBAC.
  - Création et édition des plans tarifaires (`plans`), des fonctionnalités/quotas (`plan_features`), des codes promo et des périodes d'essai.
  - Configuration des connecteurs externes (fournisseurs sportifs/cotes, PSP Stripe/Mobile Money, webhooks).
  - Gestion du mode maintenance, purge contrôlée des environnements de test (`synthetic_dev`), accès complet aux journaux de sécurité et export de conformité RGPD.
  - **Règle d'intégrité** : Même le `super_admin` ne peut jamais supprimer une ligne de `portfolio_transactions` ou `audit_logs` ; toute correction de solde virtuel passe obligatoirement par une écriture compensatoire de type `admin_adjustment` tracée et justifiée.

---

## 4. Matrice complète des capacités (Acteurs × Domaines)

> **Légende** : `✅` Autorisé | `🔒` Restreint / Quota selon `plan_features` en DB | `👁️` Lecture seule | `❌` Interdit | `⚙️` Supervision / Administration

| Domaine / Fonctionnalité | Visiteur | Gratuit (`free`) | Starter (`starter`) | Pro (`pro`) | Premium (`premium`) | Admin | Super Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Pages publiques, tarifs, mentions légales** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Inscription / Connexion / Profil / Langue (`fr`/`en`)** | ✅ (Auth) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Consultation matchs, compétitions, cotes pré-match** | 👁️ (Aperçu) | ✅ | ✅ | ✅ | ✅ | ⚙️ | ⚙️ |
| **Portefeuilles virtuels (multi-devises EUR/XAF/USD)** | ❌ | 🔒 (1) | 🔒 (3) | 🔒 (10) | 🔒 (Illimité*) | ⚙️ | ⚙️ |
| **Méthodes de mise (`fixed`, `flat`, `percentage`, `proportional`)** | ❌ | ✅ (Base) | ✅ | ✅ | ✅ | ⚙️ | ⚙️ |
| **Méthodes avancées (`fractional_kelly`, `custom`)** | ❌ | ❌ | ✅ | ✅ | ✅ | ⚙️ | ⚙️ |
| **Simulation de tickets simples & combinés** | ❌ | 🔒 (Quota/mois) | 🔒 (Étendu) | ✅ | ✅ | ⚙️ | ⚙️ |
| **Re-règlement manuel audité d'un ticket** | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (Motif req.) | ✅ (Motif req.) |
| **Constructeur de stratégies (`AND`/`OR`, 8 opérateurs)** | ❌ | 🔒 (2 max) | 🔒 (10 max) | 🔒 (50 max) | 🔒 (Illimité*) | ⚙️ | ⚙️ |
| **Backtesting asynchrone (profondeur & runs/mois)** | ❌ | 🔒 (Limité) | 🔒 (Standard) | 🔒 (Avancé) | 🔒 (Prioritaire) | ⚙️ | ⚙️ |
| **Split Train/Validation & Comparateur stratégies** | ❌ | ❌ | ❌ | ✅ | ✅ | ⚙️ | ⚙️ |
| **Tests Walk-Forward & Diagnostics anti-overfitting avancés** | ❌ | ❌ | ❌ | 🔒 (Basique) | ✅ (Complet) | ⚙️ | ⚙️ |
| **Exports analytiques (CSV / PDF)** | ❌ | ❌ | 🔒 (CSV) | ✅ (CSV/PDF) | ✅ (CSV/PDF) | ⚙️ | ⚙️ |
| **Mode Mobile Offline-First (brouillons & sync)** | ❌ | ✅ | ✅ | ✅ | ✅ | ⚙️ | ⚙️ |
| **Participation Challenges & Classements / Badges** | 👁️ (Public) | ✅ | ✅ | ✅ | ✅ | ⚙️ (Gestion) | ⚙️ (Gestion) |
| **Notifications (In-app, Email, Push FCM)** | ❌ | ✅ | ✅ | ✅ | ✅ | ⚙️ | ⚙️ |
| **Gestion abonnement personnel & factures** | ❌ | ✅ (Upgrade) | ✅ | ✅ | ✅ | ❌ (Interne) | ❌ (Interne) |
| **Gestion flux sportifs, matchs, cotes, `data_origin`** | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Modération utilisateurs & suspension de comptes** | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Consultation des `audit_logs` & supervision queues** | ❌ | ❌ | ❌ | ❌ | ❌ | 👁️ | ✅ |
| **Configuration Plans, Quotas, Coupons, Prix (DB)** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Gestion des rôles `admin` / `super_admin` & Secrets PSP** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

*\* « Illimité » s'entend sous réserve d'une limite anti-abus technique configurable en base (`fair_use_cap`, ex. 100 portefeuilles, 500 stratégies) afin de protéger l'infrastructure.*

---

## 5. Règles de gouvernance des comptes et transitions d'état

1. **Création de compte** : Tout nouvel inscrit reçoit automatiquement le rôle RBAC `user` et un rattachement au plan actif `free` (ou un essai configuré si éligible), ainsi que la création optionnelle de son premier portefeuille virtuel lors de l'onboarding.
2. **Changement de plan (Upgrade / Downgrade)** : Modifie uniquement l'entité `subscriptions`. En cas de downgrade vers un plan dont le quota est inférieur aux ressources existantes (ex. 5 portefeuilles actifs alors que le plan `free` en autorise 1), les ressources existantes **ne sont jamais supprimées** : elles passent en mode lecture seule (`archived` ou `read_only_over_quota`) jusqu'à ce que l'utilisateur archive le surplus ou réactive un plan supérieur.
3. **Suspension de compte (`suspended_at`)** : Un compte suspendu par un `admin` voit tous ses jetons Sanctum immédiatement révoqués, ses backtests en file annulés et ses synchronisations mobiles rejetées (`403 Account Suspended`).
4. **Sécurité des comptes privilégiés** : Les comptes `admin` et `super_admin` doivent activer l'authentification à deux facteurs (2FA TOTP) en production et voient chacune de leurs actions mutantes enregistrées dans `audit_logs` (acteur, IP, user-agent, ressource, diff avant/après, horodatage UTC).
