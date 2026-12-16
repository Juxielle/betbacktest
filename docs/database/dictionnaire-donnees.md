# Dictionnaire Exhaustif des Données — BETLAB

> **SGBD** : MySQL 8.0 (`InnoDB`, `utf8mb4_unicode_ci`, UTC strict)  
> **Couverture** : **62 tables** réparties sur les 11 domaines du monolithe modulaire  
> **Conventions de précision** : `DECIMAL(15,2)` pour les montants virtuels/facturation · `DECIMAL(10,4)` pour les cotes et métriques · `DATETIME(3)` / `TIMESTAMP` en UTC · `TINYINT(1)` pour les booléens · Zéro `FLOAT`.

---

## 0. Énumérations Canoniques Partagées (PHP 8.3 Backed Enums)

| Enum | Valeurs Exactes (`VARCHAR(32)` / `ENUM`) | Usage |
|---|---|---|
| `DataOrigin` | `live_provider`, `verified_historical`, `synthetic_dev`, `manual_admin` | Traçabilité de provenance des données sportives et de cotes |
| `UserStatus` | `ACTIVE`, `SUSPENDED`, `PENDING_VERIFICATION`, `DEACTIVATED` | État du compte utilisateur |
| `RoleCode` | `USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN` | Rôles RBAC (indépendants des plans SaaS) |
| `PlanCode` | `FREE`, `PRO`, `ELITE`, `ENTERPRISE` | Offres d'abonnement SaaS |
| `SubscriptionStatus` | `TRIALING`, `ACTIVE`, `PAST_DUE`, `CANCELLED`, `EXPIRED`, `INCOMPLETE` | Cycle de vie abonnement SaaS |
| `MatchStatus` | `SCHEDULED`, `LIVE`, `HALFTIME`, `FINISHED`, `POSTPONED`, `CANCELLED`, `ABANDONED`, `AWARDED` | Cycle de vie d'un match sportif |
| `TicketType` | `SIMPLE`, `COMBINED`, `SYSTEM` | Type de ticket virtuel |
| `TicketStatus` | `PENDING_SYNC`, `OPEN`, `WON`, `LOST`, `VOID`, `PARTIAL_WON`, `EXPIRED`, `REJECTED`, `CANCELLED` | Cycle de vie d'un ticket virtuel |
| `SelectionResult` | `PENDING`, `WON`, `LOST`, `VOID`, `HALF_WON`, `HALF_LOST` | Résultat d'une sélection ou d'un pari unitaire |
| `PortfolioTxType` | `INITIAL_GRANT`, `VIRTUAL_RELOAD`, `STAKE_DEBIT`, `PAYOUT_CREDIT`, `VOID_REFUND`, `ADJUSTMENT` | Type de mouvement dans le ledger virtuel |
| `StakingModel` | `FLAT`, `PERCENTAGE_BANKROLL`, `KELLY_FRACTIONAL`, `TARGET_PROFIT` | Modèle de gestion de mise en stratégie/backtest |
| `RunStatus` | `QUEUED`, `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED` | État d'exécution d'un `strategy_run` |
| `SyncOpStatus` | `RECEIVED`, `PROCESSING`, `APPLIED`, `REJECTED`, `CONFLICT`, `FAILED_TEMP` | État d'une opération de synchronisation serveur |

---

## 1. Domaine `Identity` (9 tables)

### 1.1 `users`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK interne |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE`, identifiant public API |
| `email` | `VARCHAR(191)` | NON | — | `UNIQUE`, normalisé en minuscules |
| `email_verified_at` | `TIMESTAMP` | OUI | `NULL` | Date UTC de vérification d'email |
| `password` | `VARCHAR(255)` | NON | — | Hash Argon2id/Bcrypt |
| `status` | `VARCHAR(32)` | NON | `'ACTIVE'` | `UserStatus` (`ACTIVE`, `SUSPENDED`, `PENDING_VERIFICATION`, `DEACTIVATED`) |
| `remember_token` | `VARCHAR(100)` | OUI | `NULL` | Token de session Web |
| `last_login_at` | `DATETIME(3)` | OUI | `NULL` | Dernière connexion UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |
| `deleted_at` | `TIMESTAMP` | OUI | `NULL` | Soft delete RGPD |

### 1.2 `user_profiles`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `UNIQUE`, `FK -> users.id` |
| `username` | `VARCHAR(64)` | NON | — | `UNIQUE`, pseudonyme public (challenges) |
| `first_name` | `VARCHAR(100)` | OUI | `NULL` | Prénom |
| `last_name` | `VARCHAR(100)` | OUI | `NULL` | Nom |
| `avatar_url` | `VARCHAR(500)` | OUI | `NULL` | URL d'avatar S3/CDN |
| `country_code` | `CHAR(2)` | OUI | `NULL` | Code pays ISO 3166-1 alpha-2 |
| `bio` | `VARCHAR(500)` | OUI | `NULL` | Courte présentation |
| `experience_level` | `VARCHAR(32)` | NON | `'BEGINNER'` | `BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `QUANT` |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 1.3 `user_preferences`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `UNIQUE`, `FK -> users.id` |
| `locale` | `VARCHAR(10)` | NON | `'fr'` | Langue UI (`fr`, `en`, `es`, `de`) |
| `timezone` | `VARCHAR(64)` | NON | `'UTC'` | Fuseau IANA d'affichage |
| `odds_format` | `VARCHAR(16)` | NON | `'DECIMAL'` | `DECIMAL`, `FRACTIONAL`, `AMERICAN` |
| `virtual_currency` | `VARCHAR(8)` | NON | `'VCRED'` | Unité virtuelle affichée (`VCRED`, `VEUR`, `VUSD`) |
| `theme` | `VARCHAR(16)` | NON | `'DARK'` | `DARK`, `LIGHT`, `SYSTEM` |
| `odds_change_policy` | `VARCHAR(32)` | NON | `'REJECT_ON_LOWER_ODDS'` | `REJECT_ON_LOWER_ODDS`, `ACCEPT_ANY_ODDS`, `REJECT_ON_ANY_CHANGE` |
| `notifications_json` | `JSON` | NON | — | Préférences de canaux push/email/in-app |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 1.4 `user_devices`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `device_uuid` | `CHAR(36)` | NON | — | `UNIQUE`, UUID v4 généré par l'appareil |
| `platform` | `VARCHAR(16)` | NON | — | `IOS`, `ANDROID`, `WEB` |
| `device_name` | `VARCHAR(120)` | OUI | `NULL` | Nom lisible (ex. "Pixel 9 Pro") |
| `os_version` | `VARCHAR(32)` | OUI | `NULL` | Version OS |
| `app_version` | `VARCHAR(32)` | OUI | `NULL` | Version application mobile/web |
| `push_token` | `VARCHAR(512)` | OUI | `NULL` | Token FCM/APNs |
| `is_active` | `TINYINT(1)` | NON | `1` | Appareil autorisé ou révoqué |
| `last_seen_at` | `DATETIME(3)` | OUI | `NULL` | Dernière activité UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 1.5 `roles`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(32)` | NON | — | `UNIQUE`, `RoleCode` (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`) |
| `name` | `VARCHAR(100)` | NON | — | Libellé lisible |
| `description` | `VARCHAR(255)` | OUI | `NULL` | Description du périmètre |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 1.6 `permissions`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(100)` | NON | — | `UNIQUE`, ex. `admin.users.suspend`, `admin.providers.trigger` |
| `domain` | `VARCHAR(64)` | NON | — | Domaine concerné |
| `description` | `VARCHAR(255)` | OUI | `NULL` | Description de l'autorisation |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 1.7 `role_permissions`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `role_id` | `BIGINT UNSIGNED` | NON | — | `PK`, `FK -> roles.id` |
| `permission_id` | `BIGINT UNSIGNED` | NON | — | `PK`, `FK -> permissions.id` |

### 1.8 `user_roles`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `user_id` | `BIGINT UNSIGNED` | NON | — | `PK`, `FK -> users.id` |
| `role_id` | `BIGINT UNSIGNED` | NON | — | `PK`, `FK -> roles.id` |
| `assigned_by` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> users.id`, administrateur ayant attribué le rôle |
| `assigned_at` | `TIMESTAMP` | NON | `CURRENT_TIMESTAMP` | Date d'attribution UTC |

### 1.9 `personal_access_tokens`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `tokenable_type` | `VARCHAR(191)` | NON | — | Classe Sanctum (`User`) |
| `tokenable_id` | `BIGINT UNSIGNED` | NON | — | ID utilisateur |
| `user_device_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> user_devices.id` (révocation par appareil) |
| `name` | `VARCHAR(191)` | NON | — | Nom du token |
| `token` | `VARCHAR(64)` | NON | — | `UNIQUE`, SHA-256 du token |
| `abilities` | `TEXT` | OUI | `NULL` | Scopes JSON autorisés |
| `last_used_at` | `TIMESTAMP` | OUI | `NULL` | Dernier usage UTC |
| `expires_at` | `TIMESTAMP` | OUI | `NULL` | Expiration UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

---

## 2. Domaine `Subscription` (9 tables)

### 2.1 `plans`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `code` | `VARCHAR(32)` | NON | — | `UNIQUE`, `PlanCode` (`FREE`, `PRO`, `ELITE`, `ENTERPRISE`) |
| `name` | `VARCHAR(100)` | NON | — | Nom commercial du plan |
| `description` | `TEXT` | OUI | `NULL` | Description marketing |
| `price_monthly` | `DECIMAL(15,2)` | NON | `0.00` | Tarif mensuel SaaS HT/TTC |
| `price_yearly` | `DECIMAL(15,2)` | NON | `0.00` | Tarif annuel SaaS |
| `currency_code` | `CHAR(3)` | NON | `'EUR'` | Devise ISO 4217 de facturation SaaS |
| `trial_days` | `SMALLINT UNSIGNED` | NON | `0` | Jours d'essai gratuit |
| `is_active` | `TINYINT(1)` | NON | `1` | Plan disponible à la souscription |
| `sort_order` | `SMALLINT UNSIGNED` | NON | `0` | Ordre d'affichage |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 2.2 `plan_features`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `plan_id` | `BIGINT UNSIGNED` | NON | — | `FK -> plans.id` |
| `feature_key` | `VARCHAR(64)` | NON | — | Clé de quota (ex. `max_portfolios`, `max_backtests_per_month`, `walk_forward_enabled`, `history_depth_months`) |
| `value_type` | `VARCHAR(16)` | NON | `'INTEGER'` | `INTEGER`, `BOOLEAN`, `STRING` |
| `feature_value` | `VARCHAR(64)` | NON | — | Valeur configurée (`-1` = illimité) |
| `description` | `VARCHAR(255)` | OUI | `NULL` | Libellé comparateur de plans |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 2.3 `payment_providers`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(32)` | NON | — | `UNIQUE`, ex. `stripe`, `paddle`, `manual_invoice` |
| `name` | `VARCHAR(100)` | NON | — | Nom du prestataire |
| `is_active` | `TINYINT(1)` | NON | `1` | Prestataire actif |
| `config_meta_json` | `JSON` | OUI | `NULL` | Métadonnées non secrètes (jamais de clé privée) |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 2.4 `subscriptions`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `plan_id` | `BIGINT UNSIGNED` | NON | — | `FK -> plans.id` |
| `payment_provider_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> payment_providers.id` (`NULL` pour `FREE`) |
| `external_subscription_id` | `VARCHAR(191)` | OUI | `NULL` | ID abonnement chez le prestataire |
| `billing_cycle` | `VARCHAR(16)` | NON | `'MONTHLY'` | `MONTHLY`, `YEARLY`, `LIFETIME` |
| `status` | `VARCHAR(32)` | NON | `'ACTIVE'` | `SubscriptionStatus` |
| `trial_ends_at` | `DATETIME(3)` | OUI | `NULL` | Fin de période d'essai UTC |
| `current_period_start` | `DATETIME(3)` | NON | — | Début période courante UTC |
| `current_period_end` | `DATETIME(3)` | OUI | `NULL` | Fin période courante UTC |
| `cancel_at_period_end` | `TINYINT(1)` | NON | `0` | Annulation programmée en fin de période |
| `cancelled_at` | `DATETIME(3)` | OUI | `NULL` | Date d'annulation UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 2.5 `subscription_transactions`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `subscription_id` | `BIGINT UNSIGNED` | NON | — | `FK -> subscriptions.id` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `payment_provider_id` | `BIGINT UNSIGNED` | NON | — | `FK -> payment_providers.id` |
| `external_transaction_id` | `VARCHAR(191)` | OUI | `NULL` | ID transaction Stripe/Paddle |
| `amount` | `DECIMAL(15,2)` | NON | — | Montant facturé pour l'abonnement SaaS |
| `currency_code` | `CHAR(3)` | NON | `'EUR'` | Devise ISO 4217 |
| `status` | `VARCHAR(32)` | NON | — | `PENDING`, `SUCCEEDED`, `FAILED`, `REFUNDED` |
| `failure_reason` | `VARCHAR(255)` | OUI | `NULL` | Motif d'échec bancaire |
| `paid_at` | `DATETIME(3)` | OUI | `NULL` | Date d'encaissement UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 2.6 `invoices`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `invoice_number` | `VARCHAR(64)` | NON | — | `UNIQUE`, séquence légale (ex. `BL-2026-000012`) |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `subscription_id` | `BIGINT UNSIGNED` | NON | — | `FK -> subscriptions.id` |
| `subscription_transaction_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> subscription_transactions.id` |
| `subtotal_amount` | `DECIMAL(15,2)` | NON | — | Montant HT |
| `discount_amount` | `DECIMAL(15,2)` | NON | `0.00` | Remise coupon |
| `tax_amount` | `DECIMAL(15,2)` | NON | `0.00` | TVA applicable |
| `total_amount` | `DECIMAL(15,2)` | NON | — | Montant TTC |
| `currency_code` | `CHAR(3)` | NON | `'EUR'` | Devise ISO 4217 |
| `status` | `VARCHAR(32)` | NON | `'ISSUED'` | `DRAFT`, `ISSUED`, `PAID`, `VOID` |
| `pdf_storage_path` | `VARCHAR(500)` | OUI | `NULL` | Chemin S3 de la facture PDF |
| `issued_at` | `DATETIME(3)` | NON | — | Date d'émission UTC |
| `paid_at` | `DATETIME(3)` | OUI | `NULL` | Date de règlement UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 2.7 `coupons`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `code` | `VARCHAR(64)` | NON | — | `UNIQUE`, code promotionnel majuscule |
| `discount_type` | `VARCHAR(16)` | NON | — | `PERCENTAGE`, `FIXED_AMOUNT` |
| `discount_value` | `DECIMAL(10,4)` | NON | — | Valeur de remise (% ou montant fixe) |
| `currency_code` | `CHAR(3)` | OUI | `NULL` | Requis si `FIXED_AMOUNT` |
| `max_redemptions` | `INT UNSIGNED` | OUI | `NULL` | Plafond global (`NULL` = illimité) |
| `redemptions_count` | `INT UNSIGNED` | NON | `0` | Compteur atomique d'utilisations |
| `valid_from` | `DATETIME(3)` | OUI | `NULL` | Début de validité UTC |
| `valid_until` | `DATETIME(3)` | OUI | `NULL` | Fin de validité UTC |
| `is_active` | `TINYINT(1)` | NON | `1` | Coupon actif |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 2.8 `coupon_redemptions`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `coupon_id` | `BIGINT UNSIGNED` | NON | — | `FK -> coupons.id` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `subscription_id` | `BIGINT UNSIGNED` | NON | — | `FK -> subscriptions.id` |
| `discount_applied` | `DECIMAL(15,2)` | NON | — | Montant réel de la remise appliquée |
| `redeemed_at` | `DATETIME(3)` | NON | — | Date d'application UTC |

### 2.9 `payment_webhooks`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `payment_provider_id` | `BIGINT UNSIGNED` | NON | — | `FK -> payment_providers.id` |
| `external_event_id` | `VARCHAR(191)` | NON | — | ID unique d'événement prestataire (idempotence) |
| `event_type` | `VARCHAR(100)` | NON | — | Ex. `invoice.paid`, `customer.subscription.deleted` |
| `payload_json` | `JSON` | NON | — | Corps JSON brut vérifié par signature |
| `status` | `VARCHAR(32)` | NON | `'RECEIVED'` | `RECEIVED`, `PROCESSED`, `FAILED`, `IGNORED` |
| `error_message` | `TEXT` | OUI | `NULL` | Trace d'erreur si `FAILED` |
| `processed_at` | `DATETIME(3)` | OUI | `NULL` | Date de traitement UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Date de réception UTC |

---

## 3. Domaine `Sports` (11 tables)

### 3.1 `sports`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(32)` | NON | — | `UNIQUE`, ex. `FOOTBALL`, `BASKETBALL`, `TENNIS` |
| `slug` | `VARCHAR(64)` | NON | — | `UNIQUE`, slug URL |
| `name` | `VARCHAR(100)` | NON | — | Nom canonique |
| `icon_key` | `VARCHAR(64)` | OUI | `NULL` | Clé d'icône frontend |
| `is_active` | `TINYINT(1)` | NON | `1` | Sport activé sur la plateforme |
| `sort_order` | `SMALLINT UNSIGNED` | NON | `0` | Ordre d'affichage |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.2 `countries`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `iso_alpha2` | `CHAR(2)` | NON | — | `UNIQUE`, ex. `FR`, `GB`, `ES` |
| `iso_alpha3` | `CHAR(3)` | NON | — | `UNIQUE`, ex. `FRA`, `GBR`, `ESP` |
| `name` | `VARCHAR(120)` | NON | — | Nom canonique |
| `flag_url` | `VARCHAR(500)` | OUI | `NULL` | URL drapeau |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 3.3 `competitions`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `sport_id` | `BIGINT UNSIGNED` | NON | — | `FK -> sports.id` |
| `country_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> countries.id` (`NULL` pour compétitions internationales) |
| `provider_code` | `VARCHAR(32)` | NON | — | Code du fournisseur source |
| `external_id` | `VARCHAR(100)` | NON | — | ID chez le fournisseur |
| `name` | `VARCHAR(150)` | NON | — | Nom de la compétition |
| `slug` | `VARCHAR(150)` | NON | — | Slug unique par sport |
| `competition_type` | `VARCHAR(32)` | NON | `'LEAGUE'` | `LEAGUE`, `CUP`, `TOURNAMENT`, `FRIENDLY` |
| `tier` | `TINYINT UNSIGNED` | NON | `1` | Niveau hiérarchique (1 = 1re division) |
| `logo_url` | `VARCHAR(500)` | OUI | `NULL` | Logo officiel |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `is_active` | `TINYINT(1)` | NON | `1` | Visible et suivie |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.4 `seasons`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `competition_id` | `BIGINT UNSIGNED` | NON | — | `FK -> competitions.id` |
| `provider_code` | `VARCHAR(32)` | NON | — | Code fournisseur |
| `external_id` | `VARCHAR(100)` | NON | — | ID externe saison |
| `name` | `VARCHAR(64)` | NON | — | Ex. `2025/2026` |
| `start_date` | `DATE` | NON | — | Date de début |
| `end_date` | `DATE` | NON | — | Date de fin |
| `is_current` | `TINYINT(1)` | NON | `0` | Saison active courante |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.5 `stadiums`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `country_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> countries.id` |
| `provider_code` | `VARCHAR(32)` | NON | — | Code fournisseur |
| `external_id` | `VARCHAR(100)` | NON | — | ID externe stade |
| `name` | `VARCHAR(150)` | NON | — | Nom du stade |
| `city` | `VARCHAR(120)` | OUI | `NULL` | Ville |
| `capacity` | `INT UNSIGNED` | OUI | `NULL` | Capacité |
| `surface` | `VARCHAR(32)` | OUI | `NULL` | `GRASS`, `TURF`, `CLAY`, `HARD`, `INDOOR` |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.6 `teams`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `sport_id` | `BIGINT UNSIGNED` | NON | — | `FK -> sports.id` |
| `country_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> countries.id` |
| `stadium_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> stadiums.id` |
| `provider_code` | `VARCHAR(32)` | NON | — | Code fournisseur |
| `external_id` | `VARCHAR(100)` | NON | — | ID externe équipe |
| `name` | `VARCHAR(150)` | NON | — | Nom complet |
| `short_name` | `VARCHAR(32)` | OUI | `NULL` | Abréviation (ex. `PSG`, `ARS`) |
| `logo_url` | `VARCHAR(500)` | OUI | `NULL` | URL écusson |
| `is_national` | `TINYINT(1)` | NON | `0` | Sélection nationale |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.7 `players`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `team_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> teams.id` |
| `country_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> countries.id` |
| `provider_code` | `VARCHAR(32)` | NON | — | Code fournisseur |
| `external_id` | `VARCHAR(100)` | NON | — | ID externe joueur |
| `full_name` | `VARCHAR(150)` | NON | — | Nom complet |
| `position` | `VARCHAR(32)` | OUI | `NULL` | Poste (`GK`, `DEF`, `MID`, `FWD`, etc.) |
| `birth_date` | `DATE` | OUI | `NULL` | Date de naissance |
| `is_active` | `TINYINT(1)` | NON | `1` | Actif dans l'effectif |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.8 `matches`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `sport_id` | `BIGINT UNSIGNED` | NON | — | `FK -> sports.id` |
| `competition_id` | `BIGINT UNSIGNED` | NON | — | `FK -> competitions.id` |
| `season_id` | `BIGINT UNSIGNED` | NON | — | `FK -> seasons.id` |
| `stadium_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> stadiums.id` |
| `home_team_id` | `BIGINT UNSIGNED` | NON | — | `FK -> teams.id` |
| `away_team_id` | `BIGINT UNSIGNED` | NON | — | `FK -> teams.id`, `CHECK (home_team_id <> away_team_id)` |
| `provider_code` | `VARCHAR(32)` | NON | — | Code fournisseur |
| `external_id` | `VARCHAR(100)` | NON | — | ID externe match |
| `round_name` | `VARCHAR(64)` | OUI | `NULL` | Journée / phase (ex. `Matchday 24`) |
| `kickoff_at` | `DATETIME(3)` | NON | — | **Coup d'envoi officiel UTC** (référence cutoff pré-match) |
| `finished_at` | `DATETIME(3)` | OUI | `NULL` | Fin officielle UTC (référence Point-in-Time) |
| `status` | `VARCHAR(32)` | NON | `'SCHEDULED'` | `MatchStatus` |
| `home_score_ft` | `SMALLINT UNSIGNED` | OUI | `NULL` | Score domicile temps réglementaire |
| `away_score_ft` | `SMALLINT UNSIGNED` | OUI | `NULL` | Score extérieur temps réglementaire |
| `home_score_ht` | `SMALLINT UNSIGNED` | OUI | `NULL` | Score domicile mi-temps |
| `away_score_ht` | `SMALLINT UNSIGNED` | OUI | `NULL` | Score extérieur mi-temps |
| `extra_scores_json` | `JSON` | OUI | `NULL` | Prolongations, tirs au but, sets/quarts |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.9 `match_statistics`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `match_id` | `BIGINT UNSIGNED` | NON | — | `FK -> matches.id` |
| `team_id` | `BIGINT UNSIGNED` | NON | — | `FK -> teams.id` |
| `period` | `VARCHAR(16)` | NON | `'FULL_TIME'` | `FULL_TIME`, `FIRST_HALF`, `SECOND_HALF` |
| `possession_pct` | `DECIMAL(10,4)` | OUI | `NULL` | Possession (%) |
| `shots_total` | `SMALLINT UNSIGNED` | OUI | `NULL` | Tirs totaux |
| `shots_on_target` | `SMALLINT UNSIGNED` | OUI | `NULL` | Tirs cadrés |
| `expected_goals` | `DECIMAL(10,4)` | OUI | `NULL` | xG (Expected Goals) |
| `corners` | `SMALLINT UNSIGNED` | OUI | `NULL` | Corners |
| `fouls` | `SMALLINT UNSIGNED` | OUI | `NULL` | Fautes |
| `yellow_cards` | `TINYINT UNSIGNED` | OUI | `NULL` | Cartons jaunes |
| `red_cards` | `TINYINT UNSIGNED` | OUI | `NULL` | Cartons rouges |
| `extra_stats_json` | `JSON` | OUI | `NULL` | Statistiques spécifiques au sport (aces, rebonds, etc.) |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `recorded_at` | `DATETIME(3)` | NON | — | Horodatage UTC d'enregistrement |

### 3.10 `team_season_standings`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `season_id` | `BIGINT UNSIGNED` | NON | — | `FK -> seasons.id` |
| `team_id` | `BIGINT UNSIGNED` | NON | — | `FK -> teams.id` |
| `as_of_date` | `DATE` | NON | — | Date de référence du classement (Point-in-Time) |
| `position` | `SMALLINT UNSIGNED` | NON | — | Rang dans le classement |
| `played` | `SMALLINT UNSIGNED` | NON | `0` | Matchs joués |
| `won` | `SMALLINT UNSIGNED` | NON | `0` | Victoires |
| `drawn` | `SMALLINT UNSIGNED` | NON | `0` | Nuls |
| `lost` | `SMALLINT UNSIGNED` | NON | `0` | Défaites |
| `goals_for` | `SMALLINT UNSIGNED` | NON | `0` | Buts/points marqués |
| `goals_against` | `SMALLINT UNSIGNED` | NON | `0` | Buts/points encaissés |
| `points` | `SMALLINT` | NON | `0` | Points au classement (signé pour pénalités) |
| `form_last_5` | `VARCHAR(10)` | OUI | `NULL` | Ex. `WWDLW` |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 3.11 `data_provider_sync_logs`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `provider_code` | `VARCHAR(32)` | NON | — | Code fournisseur (`api_football`, `the_odds_api`, etc.) |
| `domain` | `VARCHAR(32)` | NON | — | `SPORTS`, `ODDS` |
| `sync_type` | `VARCHAR(32)` | NON | — | `UPCOMING`, `RESULTS`, `HISTORICAL_IMPORT`, `ODDS_SNAPSHOT` |
| `status` | `VARCHAR(32)` | NON | — | `RUNNING`, `SUCCESS`, `PARTIAL`, `FAILED` |
| `records_fetched` | `INT UNSIGNED` | NON | `0` | Enregistrements récupérés |
| `records_upserted` | `INT UNSIGNED` | NON | `0` | Enregistrements insérés/mis à jour |
| `duration_ms` | `INT UNSIGNED` | OUI | `NULL` | Durée d'exécution en ms |
| `error_summary` | `TEXT` | OUI | `NULL` | Erreur sanitizée (aucun secret) |
| `started_at` | `DATETIME(3)` | NON | — | Début UTC |
| `finished_at` | `DATETIME(3)` | OUI | `NULL` | Fin UTC |

---

## 4. Domaine `Odds` (5 tables)

### 4.1 `bookmakers`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(64)` | NON | — | `UNIQUE`, ex. `pinnacle`, `bet365`, `market_avg` |
| `name` | `VARCHAR(120)` | NON | — | Nom de référence du bookmaker |
| `is_sharp` | `TINYINT(1)` | NON | `0` | Indique un bookmaker de référence analytique (*sharp*) |
| `is_active` | `TINYINT(1)` | NON | `1` | Actif pour collecte/backtesting |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 4.2 `odds_providers`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(64)` | NON | — | `UNIQUE`, code agrégateur de cotes |
| `name` | `VARCHAR(120)` | NON | — | Nom de l'agrégateur |
| `is_active` | `TINYINT(1)` | NON | `1` | Actif |
| `priority` | `SMALLINT UNSIGNED` | NON | `100` | Priorité de sélection si plusieurs sources |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 4.3 `markets`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `sport_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> sports.id` (`NULL` = marché générique multi-sports) |
| `code` | `VARCHAR(64)` | NON | — | Ex. `1X2`, `MONEYLINE`, `OVER_UNDER`, `BTTS`, `DOUBLE_CHANCE`, `ASIAN_HANDICAP` |
| `name` | `VARCHAR(120)` | NON | — | Libellé canonique |
| `category` | `VARCHAR(32)` | NON | `'MAIN'` | `MAIN`, `GOALS`, `HANDICAP`, `HALFTIME`, `SPECIAL` |
| `is_active` | `TINYINT(1)` | NON | `1` | Marché actif |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 4.4 `market_selections`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `market_id` | `BIGINT UNSIGNED` | NON | — | `FK -> markets.id` |
| `code` | `VARCHAR(64)` | NON | — | Ex. `HOME`, `DRAW`, `AWAY`, `OVER`, `UNDER`, `YES`, `NO` |
| `line_value` | `DECIMAL(10,4)` | NON | `0.0000` | Ligne numérique (ex. `2.5000` pour Over 2.5, `-0.5000` pour AH -0.5, `0.0000` si sans ligne) |
| `label` | `VARCHAR(120)` | NON | — | Libellé affichable |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 4.5 `odds_snapshots` *(Partitionnée mensuellement sur `collected_at`)*
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | Partie 1 de PK composite `(id, collected_at)` |
| `uuid` | `CHAR(36)` | NON | — | Identifiant public du snapshot |
| `match_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `matches.id` |
| `bookmaker_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `bookmakers.id` |
| `odds_provider_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `odds_providers.id` |
| `market_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `markets.id` |
| `market_selection_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `market_selections.id` |
| `odds_value` | `DECIMAL(10,4)` | NON | — | Cote décimale (`CHECK >= 1.0001`) |
| `implied_probability` | `DECIMAL(10,4)` | NON | — | Probabilité implicite brute `1 / odds_value` |
| `is_opening_line` | `TINYINT(1)` | NON | `0` | Indique la cote d'ouverture |
| `is_closing_line` | `TINYINT(1)` | NON | `0` | Indique la dernière cote pré-match (*Closing Line* pour CLV) |
| `data_origin` | `VARCHAR(32)` | NON | — | `DataOrigin` |
| `collected_at` | `DATETIME(3)` | NON | — | Partie 2 de PK composite, horodatage UTC de collecte |

---

## 5. Domaines `Bankroll` & `Simulation` (6 tables)

### 5.1 `portfolios`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE`, généré serveur ou `client_uuid` mobile |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `name` | `VARCHAR(120)` | NON | — | Nom du portefeuille virtuel |
| `description` | `VARCHAR(500)` | OUI | `NULL` | Objectif / stratégie associée |
| `virtual_currency` | `VARCHAR(8)` | NON | `'VCRED'` | Unité virtuelle (`VCRED`, `VEUR`, `VUSD`) |
| `initial_balance` | `DECIMAL(15,2)` | NON | `'1000.00'` | Bankroll virtuelle initiale (`> 0`) |
| `current_balance` | `DECIMAL(15,2)` | NON | `'1000.00'` | Solde virtuel disponible (`>= 0`) |
| `peak_balance` | `DECIMAL(15,2)` | NON | `'1000.00'` | Plus haut historique pour calcul rapide du drawdown |
| `max_stake_percent` | `DECIMAL(10,4)` | NON | `'10.0000'` | Garde-fou pédagogique (% max de bankroll par ticket) |
| `is_default` | `TINYINT(1)` | NON | `0` | Portefeuille par défaut |
| `is_archived` | `TINYINT(1)` | NON | `0` | Portefeuille archivé |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 5.2 `portfolio_transactions` *(Ledger immuable append-only)*
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `portfolio_id` | `BIGINT UNSIGNED` | NON | — | `FK -> portfolios.id` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `betting_ticket_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> betting_tickets.id` |
| `transaction_type` | `VARCHAR(32)` | NON | — | `PortfolioTxType` |
| `idempotency_key` | `CHAR(36)` | NON | — | Unicité par portefeuille anti-double écriture |
| `amount` | `DECIMAL(15,2)` | NON | — | Montant signé (`< 0` débit mise, `> 0` crédit gain/remboursement) |
| `balance_before` | `DECIMAL(15,2)` | NON | — | Solde avant écriture |
| `balance_after` | `DECIMAL(15,2)` | NON | — | Solde exact après écriture (`balance_before + amount`) |
| `note` | `VARCHAR(255)` | OUI | `NULL` | Libellé explicatif |
| `created_at` | `DATETIME(3)` | NON | — | Horodatage UTC immuable |

### 5.3 `betting_tickets`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE`, correspond au `client_uuid` si créé offline |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `portfolio_id` | `BIGINT UNSIGNED` | NON | — | `FK -> portfolios.id` |
| `ticket_type` | `VARCHAR(16)` | NON | `'SIMPLE'` | `TicketType` (`SIMPLE`, `COMBINED`, `SYSTEM`) |
| `system_spec` | `VARCHAR(16)` | OUI | `NULL` | Ex. `2/3`, `3/4` si `SYSTEM` |
| `status` | `VARCHAR(32)` | NON | `'OPEN'` | `TicketStatus` |
| `stake_amount` | `DECIMAL(15,2)` | NON | — | Mise virtuelle engagée (`> 0`) |
| `combined_odds` | `DECIMAL(10,4)` | NON | — | Cote combinée verrouillée par le serveur |
| `potential_payout` | `DECIMAL(15,2)` | NON | — | Gain virtuel potentiel brut |
| `settled_payout` | `DECIMAL(15,2)` | OUI | `NULL` | Gain virtuel effectivement crédité |
| `net_profit` | `DECIMAL(15,2)` | OUI | `NULL` | `settled_payout - stake_amount` |
| `placement_source` | `VARCHAR(16)` | NON | `'WEB'` | `WEB`, `MOBILE_ONLINE`, `MOBILE_OFFLINE` |
| `rejection_reason` | `VARCHAR(64)` | OUI | `NULL` | Ex. `KICKOFF_PASSED_BEFORE_SYNC`, `ODDS_CHANGED_BEFORE_SYNC`, `INSUFFICIENT_BALANCE` |
| `client_created_at` | `DATETIME(3)` | OUI | `NULL` | Horodatage client indicatif (jamais autoritaire) |
| `server_received_at` | `DATETIME(3)` | NON | — | **Horodatage autoritaire serveur UTC** comparé au `kickoff_at` |
| `settled_at` | `DATETIME(3)` | OUI | `NULL` | Date de règlement UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 5.4 `ticket_selections`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `betting_ticket_id` | `BIGINT UNSIGNED` | NON | — | `FK -> betting_tickets.id` |
| `match_id` | `BIGINT UNSIGNED` | NON | — | `FK -> matches.id` |
| `market_id` | `BIGINT UNSIGNED` | NON | — | `FK -> markets.id` |
| `market_selection_id` | `BIGINT UNSIGNED` | NON | — | `FK -> market_selections.id` |
| `odds_snapshot_id` | `BIGINT UNSIGNED` | OUI | `NULL` | Référence au snapshot de cote utilisé |
| `requested_odds` | `DECIMAL(10,4)` | NON | — | Cote demandée par le client |
| `locked_odds` | `DECIMAL(10,4)` | NON | — | Cote définitive validée par le serveur |
| `closing_odds` | `DECIMAL(10,4)` | OUI | `NULL` | Cote de clôture pré-match (calcul CLV) |
| `match_kickoff_at` | `DATETIME(3)` | NON | — | Copie figée du `kickoff_at` au moment de la validation |
| `result_status` | `VARCHAR(16)` | NON | `'PENDING'` | `SelectionResult` |
| `settled_at` | `DATETIME(3)` | OUI | `NULL` | Date de règlement de la sélection UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 5.5 `virtual_bets`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `betting_ticket_id` | `BIGINT UNSIGNED` | NON | — | `FK -> betting_tickets.id` |
| `portfolio_id` | `BIGINT UNSIGNED` | NON | — | `FK -> portfolios.id` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `combination_index` | `SMALLINT UNSIGNED` | NON | `1` | Index de combinaison (`1` pour SIMPLE/COMBINED, `1..k` pour SYSTEM) |
| `selection_ids_json` | `JSON` | NON | — | Liste des `ticket_selections.id` composant ce pari unitaire |
| `unit_stake` | `DECIMAL(15,2)` | NON | — | Mise virtuelle unitaire |
| `effective_odds` | `DECIMAL(10,4)` | NON | — | Cote effective (recalculée si une jambe est `VOID`) |
| `payout_amount` | `DECIMAL(15,2)` | OUI | `NULL` | Retour brut virtuel |
| `status` | `VARCHAR(16)` | NON | `'PENDING'` | `PENDING`, `WON`, `LOST`, `VOID` |
| `settled_at` | `DATETIME(3)` | OUI | `NULL` | Date de règlement UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 5.6 `ticket_settlements`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `betting_ticket_id` | `BIGINT UNSIGNED` | NON | — | `UNIQUE`, `FK -> betting_tickets.id` |
| `final_status` | `VARCHAR(32)` | NON | — | `WON`, `LOST`, `VOID`, `PARTIAL_WON` |
| `gross_payout` | `DECIMAL(15,2)` | NON | — | Montant virtuel crédité |
| `net_profit` | `DECIMAL(15,2)` | NON | — | Gain ou perte nette virtuelle |
| `settlement_mode` | `VARCHAR(16)` | NON | `'AUTOMATIC'` | `AUTOMATIC`, `MANUAL_ADMIN` |
| `settled_by_user_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> users.id` (si règlement manuel admin) |
| `calculation_breakdown_json` | `JSON` | NON | — | Détail auditable du calcul de règlement |
| `settled_at` | `DATETIME(3)` | NON | — | Horodatage UTC du règlement |

---

## 6. Domaines `Strategy` & `Backtesting` (8 tables)

### 6.1 `strategies`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `sport_id` | `BIGINT UNSIGNED` | NON | — | `FK -> sports.id` |
| `name` | `VARCHAR(150)` | NON | — | Nom de la stratégie |
| `description` | `TEXT` | OUI | `NULL` | Hypothèse quantitative documentée |
| `target_market_code` | `VARCHAR(64)` | NON | — | Marché cible (`1X2`, `OVER_UNDER`, `BTTS`, etc.) |
| `target_selection_code` | `VARCHAR(64)` | NON | — | Issue ciblée (`HOME`, `OVER`, etc.) |
| `target_line_value` | `DECIMAL(10,4)` | OUI | `NULL` | Ligne cible optionnelle (ex. `2.5000`) |
| `staking_model` | `VARCHAR(32)` | NON | `'FLAT'` | `StakingModel` |
| `staking_value` | `DECIMAL(10,4)` | NON | `'10.0000'` | Mise fixe, % de bankroll ou fraction Kelly |
| `max_stake_percent` | `DECIMAL(10,4)` | NON | `'5.0000'` | Plafond de mise en % de bankroll |
| `root_logic_operator` | `VARCHAR(8)` | NON | `'AND'` | `AND`, `OR` |
| `scope_filters_json` | `JSON` | OUI | `NULL` | Filtres compétitions, bookmaker de référence, min/max cotes |
| `version` | `INT UNSIGNED` | NON | `1` | Compteur de verrouillage optimiste (conflits Web/Mobile) |
| `is_active` | `TINYINT(1)` | NON | `1` | Stratégie active |
| `is_template` | `TINYINT(1)` | NON | `0` | Modèle pédagogique fourni par BETLAB |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |
| `deleted_at` | `TIMESTAMP` | OUI | `NULL` | Soft delete |

### 6.2 `strategy_condition_groups`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `strategy_id` | `BIGINT UNSIGNED` | NON | — | `FK -> strategies.id` |
| `parent_group_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> strategy_condition_groups.id` (imbrication) |
| `logic_operator` | `VARCHAR(8)` | NON | `'AND'` | `AND`, `OR` |
| `sort_order` | `SMALLINT UNSIGNED` | NON | `0` | Ordre d'évaluation |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 6.3 `strategy_conditions`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `condition_group_id` | `BIGINT UNSIGNED` | NON | — | `FK -> strategy_condition_groups.id` |
| `field_code` | `VARCHAR(64)` | NON | — | Indicateur quantitatif (ex. `PREMATCH_ODDS`, `HOME_FORM_POINTS_L5`, `AWAY_AVG_GOALS_CONCEDED_L10`, `RANK_DIFF`) |
| `operator` | `VARCHAR(16)` | NON | — | `EQ`, `NEQ`, `GT`, `GTE`, `LT`, `LTE`, `BETWEEN`, `IN`, `NOT_IN` |
| `value_json` | `JSON` | NON | — | Valeur(s) seuil typées (ex. `{"min": "1.7500", "max": "2.4000"}`) |
| `lookback_matches` | `SMALLINT UNSIGNED` | OUI | `NULL` | Fenêtre glissante de matchs antérieurs (Point-in-Time) |
| `sort_order` | `SMALLINT UNSIGNED` | NON | `0` | Ordre dans le groupe |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 6.4 `strategy_runs`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `strategy_id` | `BIGINT UNSIGNED` | NON | — | `FK -> strategies.id` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `status` | `VARCHAR(32)` | NON | `'QUEUED'` | `RunStatus` |
| `run_mode` | `VARCHAR(32)` | NON | `'STANDARD'` | `STANDARD`, `WALK_FORWARD` |
| `date_from` | `DATE` | NON | — | Début de fenêtre historique |
| `date_to` | `DATE` | NON | — | Fin de fenêtre historique |
| `initial_bankroll` | `DECIMAL(15,2)` | NON | `'1000.00'` | Bankroll virtuelle de simulation |
| `strategy_snapshot_json` | `JSON` | NON | — | Copie immuable des règles et conditions au lancement |
| `parameters_json` | `JSON` | NON | — | Paramètres d'exécution (bookmaker, fenêtre Walk-Forward, slippage simulé) |
| `data_origin_scope` | `VARCHAR(32)` | NON | `'verified_historical'` | Origine des données évaluées |
| `matches_evaluated` | `INT UNSIGNED` | NON | `0` | Nombre de matchs scannés |
| `bets_simulated` | `INT UNSIGNED` | NON | `0` | Nombre de paris déclenchés |
| `error_message` | `TEXT` | OUI | `NULL` | Erreur si `FAILED` |
| `queued_at` | `DATETIME(3)` | NON | — | Mise en file UTC |
| `started_at` | `DATETIME(3)` | OUI | `NULL` | Début worker UTC |
| `completed_at` | `DATETIME(3)` | OUI | `NULL` | Fin worker UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 6.5 `backtest_results`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `strategy_run_id` | `BIGINT UNSIGNED` | NON | — | `UNIQUE`, `FK -> strategy_runs.id` |
| `total_bets` | `INT UNSIGNED` | NON | `0` | Total paris simulés |
| `won_bets` | `INT UNSIGNED` | NON | `0` | Paris gagnants |
| `lost_bets` | `INT UNSIGNED` | NON | `0` | Paris perdants |
| `void_bets` | `INT UNSIGNED` | NON | `0` | Paris annulés/remboursés |
| `total_staked` | `DECIMAL(15,2)` | NON | `'0.00'` | Somme des mises engagées |
| `total_payout` | `DECIMAL(15,2)` | NON | `'0.00'` | Somme des retours bruts |
| `net_profit` | `DECIMAL(15,2)` | NON | `'0.00'` | `total_payout - total_staked` |
| `final_bankroll` | `DECIMAL(15,2)` | NON | `'0.00'` | Bankroll finale virtuelle |
| `roi_percent` | `DECIMAL(10,4)` | NON | `'0.0000'` | `(net_profit / initial_bankroll) * 100` |
| `yield_percent` | `DECIMAL(10,4)` | NON | `'0.0000'` | `(net_profit / total_staked_settled) * 100` |
| `winrate_percent` | `DECIMAL(10,4)` | NON | `'0.0000'` | `(won_bets / (won_bets + lost_bets)) * 100` |
| `avg_odds` | `DECIMAL(10,4)` | NON | `'0.0000'` | Cote moyenne des paris |
| `avg_clv_percent` | `DECIMAL(10,4)` | OUI | `NULL` | Closing Line Value moyen (%) |
| `max_drawdown_percent` | `DECIMAL(10,4)` | NON | `'0.0000'` | Drawdown maximal en % |
| `max_drawdown_amount` | `DECIMAL(15,2)` | NON | `'0.00'` | Drawdown maximal en valeur absolue |
| `sharpe_ratio` | `DECIMAL(10,4)` | OUI | `NULL` | Ratio rendement/volatilité des rendements par pari |
| `profit_factor` | `DECIMAL(10,4)` | OUI | `NULL` | Gains bruts / Pertes brutes |
| `expectancy` | `DECIMAL(10,4)` | NON | `'0.0000'` | Espérance moyenne par pari |
| `max_losing_streak` | `SMALLINT UNSIGNED` | NON | `0` | Plus longue série perdante |
| `max_winning_streak` | `SMALLINT UNSIGNED` | NON | `0` | Plus longue série gagnante |
| `equity_curve_json` | `JSON` | NON | — | Points échantillonnés `[{t, equity, drawdown_pct}]` |
| `monthly_breakdown_json` | `JSON` | NON | — | Agrégats mensuels (bets, profit, yield) |
| `walk_forward_metrics_json` | `JSON` | OUI | `NULL` | Métriques In-Sample / Out-of-Sample par fenêtre |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 6.6 `backtest_bets` *(Partitionnée par HASH sur `strategy_run_id`)*
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | Partie 1 de PK composite `(id, strategy_run_id)` |
| `strategy_run_id` | `BIGINT UNSIGNED` | NON | — | Partie 2 de PK composite, référence logique `strategy_runs.id` |
| `match_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `matches.id` |
| `market_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `markets.id` |
| `market_selection_id` | `BIGINT UNSIGNED` | NON | — | Référence logique `market_selections.id` |
| `wf_window_index` | `SMALLINT UNSIGNED` | OUI | `NULL` | Numéro de fenêtre Walk-Forward (`NULL` en mode `STANDARD`) |
| `wf_phase` | `VARCHAR(16)` | OUI | `NULL` | `IN_SAMPLE`, `OUT_OF_SAMPLE` |
| `odds_taken` | `DECIMAL(10,4)` | NON | — | Cote Point-in-Time prise avant `kickoff_at` |
| `closing_odds` | `DECIMAL(10,4)` | OUI | `NULL` | Cote de clôture pour calcul CLV |
| `stake_amount` | `DECIMAL(15,2)` | NON | — | Mise calculée selon `staking_model` |
| `payout_amount` | `DECIMAL(15,2)` | NON | `'0.00'` | Retour brut simulé |
| `net_profit` | `DECIMAL(15,2)` | NON | `'0.00'` | Profit/perte nette du pari |
| `bankroll_before` | `DECIMAL(15,2)` | NON | — | Bankroll avant le pari |
| `bankroll_after` | `DECIMAL(15,2)` | NON | — | Bankroll après règlement du pari |
| `outcome` | `VARCHAR(16)` | NON | — | `WON`, `LOST`, `VOID`, `HALF_WON`, `HALF_LOST` |
| `placed_at` | `DATETIME(3)` | NON | — | Horodatage UTC de prise simulée (`<= kickoff_at`) |
| `settled_at` | `DATETIME(3)` | NON | — | Horodatage UTC de règlement simulé |

### 6.7 `strategy_comparisons`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `name` | `VARCHAR(150)` | NON | — | Titre de la comparaison |
| `notes` | `TEXT` | OUI | `NULL` | Analyse comparative de l'utilisateur |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 6.8 `strategy_comparison_items`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `strategy_comparison_id` | `BIGINT UNSIGNED` | NON | — | `FK -> strategy_comparisons.id` |
| `strategy_id` | `BIGINT UNSIGNED` | NON | — | `FK -> strategies.id` |
| `strategy_run_id` | `BIGINT UNSIGNED` | NON | — | `FK -> strategy_runs.id` |
| `color_hex` | `CHAR(7)` | OUI | `NULL` | Couleur de courbe (ex. `#3B82F6`) |
| `sort_order` | `SMALLINT UNSIGNED` | NON | `0` | Ordre d'affichage |

---

## 7. Domaine `Gamification` (6 tables)

### 7.1 `challenges`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `slug` | `VARCHAR(120)` | NON | — | `UNIQUE` |
| `sport_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> sports.id` (`NULL` = multi-sports) |
| `title` | `VARCHAR(150)` | NON | — | Titre du challenge virtuel |
| `description` | `TEXT` | NON | — | Règles et critères |
| `scoring_metric` | `VARCHAR(32)` | NON | `'YIELD'` | `YIELD`, `ROI`, `NET_PROFIT`, `SHARPE` |
| `min_bets_required` | `SMALLINT UNSIGNED` | NON | `10` | Minimum de paris réglés pour être classé |
| `initial_virtual_bankroll` | `DECIMAL(15,2)` | NON | `'1000.00'` | Bankroll virtuelle dédiée |
| `status` | `VARCHAR(32)` | NON | `'UPCOMING'` | `UPCOMING`, `ACTIVE`, `COMPLETED`, `CANCELLED` |
| `starts_at` | `DATETIME(3)` | NON | — | Début UTC |
| `ends_at` | `DATETIME(3)` | NON | — | Fin UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 7.2 `challenge_entries`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `challenge_id` | `BIGINT UNSIGNED` | NON | — | `FK -> challenges.id` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `portfolio_id` | `BIGINT UNSIGNED` | NON | — | `FK -> portfolios.id` |
| `settled_bets_count` | `INT UNSIGNED` | NON | `0` | Nombre de paris réglés sur la période |
| `score_value` | `DECIMAL(10,4)` | NON | `'0.0000'` | Score calculé selon `challenges.scoring_metric` |
| `current_rank` | `INT UNSIGNED` | OUI | `NULL` | Classement courant (`NULL` si `< min_bets_required`) |
| `is_qualified` | `TINYINT(1)` | NON | `0` | Condition de qualification remplie |
| `joined_at` | `DATETIME(3)` | NON | — | Date d'inscription UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Dernier recalcul UTC |

### 7.3 `badges`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(64)` | NON | — | `UNIQUE`, ex. `FIRST_BACKTEST`, `DISCIPLINED_BANKROLL_30D` |
| `name` | `VARCHAR(120)` | NON | — | Nom du badge |
| `description` | `VARCHAR(255)` | NON | — | Condition d'obtention |
| `category` | `VARCHAR(32)` | NON | — | `SIMULATION`, `BACKTESTING`, `DISCIPLINE`, `LEARNING`, `CHALLENGE` |
| `icon_key` | `VARCHAR(64)` | NON | — | Clé d'illustration |
| `criteria_json` | `JSON` | NON | — | Critères structurés d'attribution |
| `is_active` | `TINYINT(1)` | NON | `1` | Badge actif |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 7.4 `user_badges`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `badge_id` | `BIGINT UNSIGNED` | NON | — | `FK -> badges.id` |
| `earned_at` | `DATETIME(3)` | NON | — | Date d'obtention UTC |
| `context_json` | `JSON` | OUI | `NULL` | Métadonnées de l'événement déclencheur |

### 7.5 `learning_objectives`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `code` | `VARCHAR(64)` | NON | — | `UNIQUE`, ex. `UNDERSTAND_YIELD_VS_ROI`, `AVOID_OVERFITTING` |
| `title` | `VARCHAR(150)` | NON | — | Titre pédagogique |
| `description` | `TEXT` | NON | — | Contenu / objectif d'apprentissage |
| `difficulty_level` | `VARCHAR(16)` | NON | `'BEGINNER'` | `BEGINNER`, `INTERMEDIATE`, `ADVANCED` |
| `target_value` | `INT UNSIGNED` | NON | `1` | Cible numérique à atteindre |
| `sort_order` | `SMALLINT UNSIGNED` | NON | `0` | Ordre dans le parcours |
| `is_active` | `TINYINT(1)` | NON | `1` | Actif |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |

### 7.6 `user_learning_progress`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `learning_objective_id` | `BIGINT UNSIGNED` | NON | — | `FK -> learning_objectives.id` |
| `current_value` | `INT UNSIGNED` | NON | `0` | Progression actuelle |
| `status` | `VARCHAR(16)` | NON | `'NOT_STARTED'` | `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED` |
| `completed_at` | `DATETIME(3)` | OUI | `NULL` | Date d'achèvement UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

---

## 8. Domaine `Synchronization` (3 tables)

### 8.1 `sync_devices`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `user_device_id` | `BIGINT UNSIGNED` | NON | — | `UNIQUE`, `FK -> user_devices.id` |
| `device_uuid` | `CHAR(36)` | NON | — | `UNIQUE`, UUID de l'appareil Flutter |
| `local_schema_version` | `SMALLINT UNSIGNED` | NON | `1` | Version du schéma Drift local |
| `last_pull_cursor` | `VARCHAR(255)` | OUI | `NULL` | Dernier curseur delta pull acquitté |
| `last_synced_at` | `DATETIME(3)` | OUI | `NULL` | Dernière synchronisation complète UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 8.2 `sync_operations`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `sync_device_id` | `BIGINT UNSIGNED` | NON | — | `FK -> sync_devices.id` |
| `idempotency_key` | `CHAR(36)` | NON | — | `UNIQUE (user_id, idempotency_key)` |
| `client_uuid` | `CHAR(36)` | NON | — | UUID de l'entité mutée côté client |
| `entity_type` | `VARCHAR(32)` | NON | — | `ticket`, `portfolio`, `strategy`, `user_preference` |
| `operation_type` | `VARCHAR(16)` | NON | — | `CREATE`, `UPDATE`, `DELETE` |
| `status` | `VARCHAR(32)` | NON | `'RECEIVED'` | `SyncOpStatus` |
| `reason_code` | `VARCHAR(64)` | OUI | `NULL` | Ex. `KICKOFF_PASSED_BEFORE_SYNC`, `VERSION_CONFLICT` |
| `request_payload_json` | `JSON` | NON | — | Charge utile envoyée par le mobile |
| `response_payload_json` | `JSON` | OUI | `NULL` | Réponse exacte mise en cache pour idempotence |
| `client_created_at` | `DATETIME(3)` | OUI | `NULL` | Horodatage client informatif |
| `server_received_at` | `DATETIME(3)` | NON | — | Horodatage autoritaire serveur UTC |
| `processed_at` | `DATETIME(3)` | OUI | `NULL` | Fin de traitement UTC |

### 8.3 `sync_logs`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `batch_id` | `CHAR(36)` | NON | — | `UNIQUE`, identifiant de lot push/pull |
| `user_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> users.id` |
| `sync_device_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> sync_devices.id` |
| `direction` | `VARCHAR(16)` | NON | — | `PUSH`, `PULL` |
| `operations_count` | `INT UNSIGNED` | NON | `0` | Nombre d'éléments traités |
| `conflicts_count` | `INT UNSIGNED` | NON | `0` | Nombre de conflits ou rejets dans le lot |
| `outcome` | `VARCHAR(32)` | NON | — | `SUCCESS`, `PARTIAL_CONFLICT`, `ERROR` |
| `duration_ms` | `INT UNSIGNED` | OUI | `NULL` | Durée serveur en ms |
| `details_json` | `JSON` | OUI | `NULL` | Métadonnées diagnostiques (sans secrets) |
| `created_at` | `DATETIME(3)` | NON | — | Horodatage UTC |

---

## 9. Domaine `Administration` (5 tables)

### 9.1 `audit_logs`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `actor_user_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> users.id` (`NULL` si action système) |
| `actor_role` | `VARCHAR(32)` | OUI | `NULL` | Rôle au moment de l'action |
| `action` | `VARCHAR(100)` | NON | — | Ex. `subscription.plan_changed`, `ticket.manual_settlement`, `user.suspended` |
| `entity_type` | `VARCHAR(64)` | NON | — | Type d'entité ciblée |
| `entity_uuid` | `CHAR(36)` | OUI | `NULL` | UUID de l'entité ciblée |
| `before_json` | `JSON` | OUI | `NULL` | État avant modification (données sensibles masquées) |
| `after_json` | `JSON` | OUI | `NULL` | État après modification |
| `ip_address` | `VARCHAR(45)` | OUI | `NULL` | IPv4 / IPv6 |
| `user_agent` | `VARCHAR(255)` | OUI | `NULL` | User-Agent tronqué |
| `correlation_id` | `CHAR(36)` | OUI | `NULL` | ID de corrélation HTTP/Job |
| `created_at` | `DATETIME(3)` | NON | — | Horodatage UTC immuable |

### 9.2 `system_settings`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `setting_key` | `VARCHAR(100)` | NON | — | `UNIQUE`, ex. `simulation.prematch_cutoff_seconds` |
| `setting_group` | `VARCHAR(64)` | NON | — | `GENERAL`, `SIMULATION`, `BACKTESTING`, `SYNC`, `BILLING` |
| `value_type` | `VARCHAR(16)` | NON | `'STRING'` | `STRING`, `INTEGER`, `DECIMAL`, `BOOLEAN`, `JSON` |
| `setting_value` | `TEXT` | NON | — | Valeur sérialisée |
| `is_public` | `TINYINT(1)` | NON | `0` | Exposable sur `/api/v1/config/public` |
| `description` | `VARCHAR(255)` | OUI | `NULL` | Documentation interne du paramètre |
| `updated_by_user_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> users.id` |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |

### 9.3 `notifications`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `uuid` | `CHAR(36)` | NON | — | `UNIQUE` |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `type` | `VARCHAR(64)` | NON | — | Ex. `TICKET_SETTLED`, `SYNC_TICKET_REJECTED`, `BACKTEST_COMPLETED`, `BADGE_EARNED` |
| `channel` | `VARCHAR(16)` | NON | `'IN_APP'` | `IN_APP`, `PUSH`, `EMAIL` |
| `title` | `VARCHAR(150)` | NON | — | Titre court |
| `body` | `TEXT` | NON | — | Message explicatif |
| `data_json` | `JSON` | OUI | `NULL` | Lien profond (`ticket_uuid`, `run_uuid`, `reason_code`) |
| `read_at` | `DATETIME(3)` | OUI | `NULL` | Horodatage de lecture UTC |
| `created_at` | `DATETIME(3)` | NON | — | Horodatage de création UTC |

### 9.4 `user_activities`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `user_id` | `BIGINT UNSIGNED` | NON | — | `FK -> users.id` |
| `activity_type` | `VARCHAR(64)` | NON | — | Ex. `TICKET_PLACED`, `BACKTEST_LAUNCHED`, `CHALLENGE_JOINED` |
| `entity_type` | `VARCHAR(64)` | OUI | `NULL` | Type d'entité liée |
| `entity_uuid` | `CHAR(36)` | OUI | `NULL` | UUID d'entité liée |
| `metadata_json` | `JSON` | OUI | `NULL` | Données résumées pour le fil d'activité |
| `occurred_at` | `DATETIME(3)` | NON | — | Horodatage UTC de l'événement |

### 9.5 `content_pages`
| Colonne | Type MySQL 8 | Null | Défaut | Contraintes & Description |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | NON | `AUTO_INCREMENT` | PK |
| `slug` | `VARCHAR(120)` | NON | — | Slug unique par locale (ex. `responsible-simulation`, `terms`, `guide-yield-roi`) |
| `locale` | `VARCHAR(10)` | NON | `'fr'` | Code langue (`fr`, `en`) |
| `category` | `VARCHAR(32)` | NON | `'GUIDE'` | `LEGAL`, `GUIDE`, `FAQ`, `ANNOUNCEMENT` |
| `title` | `VARCHAR(191)` | NON | — | Titre de la page |
| `body_markdown` | `LONGTEXT` | NON | — | Contenu Markdown sanitizé |
| `is_published` | `TINYINT(1)` | NON | `0` | Visible publiquement |
| `author_user_id` | `BIGINT UNSIGNED` | OUI | `NULL` | `FK -> users.id` |
| `published_at` | `DATETIME(3)` | OUI | `NULL` | Date de publication UTC |
| `created_at` | `TIMESTAMP` | OUI | `NULL` | Création UTC |
| `updated_at` | `TIMESTAMP` | OUI | `NULL` | Mise à jour UTC |
