# Conventions de Migrations & Seeders Laravel — BETLAB

> **SGBD** : MySQL 8.0 (InnoDB, `utf8mb4`, `utf8mb4_unicode_ci`)  
> **Framework** : Laravel 12 (`backend/database/migrations/` et `backend/database/seeders/`)

---

## 1. Ordre de Création des Migrations par Dépendance de Domaine

Les migrations doivent s'exécuter de façon déterministe sur une base vierge sans jamais désactiver les clés étrangères (`SET FOREIGN_KEY_CHECKS=0` est **interdit** dans les migrations). L'ordre d'horodatage suit strictement le graphe acyclique des dépendances (DAG) :

| Phase | Domaine | Tables créées dans l'ordre |
|---|---|---|
| **01** | `Identity` (Socle) | `users`, `user_profiles`, `user_preferences`, `user_devices`, `roles`, `permissions`, `role_permissions`, `user_roles`, `personal_access_tokens` |
| **02** | `Subscription` | `plans`, `plan_features`, `payment_providers`, `subscriptions`, `subscription_transactions`, `invoices`, `coupons`, `coupon_redemptions`, `payment_webhooks` |
| **03** | `Sports` | `sports`, `countries`, `competitions`, `seasons`, `stadiums`, `teams`, `players`, `matches`, `match_statistics`, `team_season_standings`, `data_provider_sync_logs` |
| **04** | `Odds` | `bookmakers`, `odds_providers`, `markets`, `market_selections`, `odds_snapshots` |
| **05** | `Bankroll` | `portfolios`, `portfolio_transactions` |
| **06** | `Simulation` | `betting_tickets`, `ticket_selections`, `virtual_bets`, `ticket_settlements` (puis ajout FK `portfolio_transactions.betting_ticket_id` si nécessaire) |
| **07** | `Strategy` | `strategies`, `strategy_condition_groups`, `strategy_conditions` |
| **08** | `Backtesting` | `strategy_runs`, `backtest_results`, `backtest_bets`, `strategy_comparisons`, `strategy_comparison_items` |
| **09** | `Gamification` | `challenges`, `challenge_entries`, `badges`, `user_badges`, `learning_objectives`, `user_learning_progress` |
| **10** | `Synchronization` | `sync_devices`, `sync_operations`, `sync_logs` |
| **11** | `Administration` | `audit_logs`, `system_settings`, `notifications`, `user_activities`, `content_pages` |

---

## 2. Conventions de Nommage Strictes

### 2.1 Fichiers de Migration
Format Laravel standard horodaté + verbe clair en `snake_case` :
- Création : `YYYY_MM_DD_HHMMSS_create_<table_name>_table.php` (ex. `2026_01_01_000100_create_betting_tickets_table.php`).
- Modification : `YYYY_MM_DD_HHMMSS_add_<column>_to_<table_name>_table.php` ou `alter_<table_name>_<description>.php`.
- Index / Partition : `YYYY_MM_DD_HHMMSS_add_composite_index_to_odds_snapshots_table.php`.

### 2.2 Nommage des Clés, Index et Contraintes (Limite MySQL : 64 caractères)

| Objet SQL | Convention | Exemple |
|---|---|---|
| Clé étrangère (`FOREIGN KEY`) | `fk_<table>_<column>` | `fk_betting_tickets_portfolio_id` |
| Contrainte d'unicité (`UNIQUE`) | `uq_<table>_<col1>_<col2>` | `uq_sync_operations_user_idempotency` |
| Index non-unique (`INDEX`) | `idx_<table>_<col1>_<col2>` | `idx_odds_snapshots_match_mkt_sel_at` |
| Contrainte de vérification (`CHECK`) | `chk_<table>_<rule>` | `chk_portfolios_balance_non_negative` |

> Toujours fournir explicitement le nom de contrainte/index dans les migrations Laravel (ex. `->index([...], 'idx_odds_snapshots_match_mkt_sel_at')`) afin d'éviter les noms auto-générés dépassant 64 caractères et de faciliter les migrations `down()` ou `ALTER TABLE` ultérieures.

---

## 3. Types de Colonnes Obligatoires dans les Migrations Laravel

| Donnée Métier | Méthode Blueprint Laravel | Type MySQL 8 Généré | Règle |
|---|---|---|---|
| PK interne | `$table->id();` | `BIGINT UNSIGNED AUTO_INCREMENT` | Obligatoire sur toutes les tables |
| UUID externe / sync | `$table->char('uuid', 36)->unique();` | `CHAR(36)` | Obligatoire sur les entités exposées API / offline |
| Montants virtuels (mise, solde, gain, prix SaaS) | `$table->decimal('stake_amount', 15, 2);` | `DECIMAL(15,2)` | **Jamais `float` ni `double`** |
| Cotes, ROI, Yield, Drawdown, probabilités | `$table->decimal('odds_value', 10, 4);` | `DECIMAL(10,4)` | **Jamais `float` ni `double`** |
| Booléens | `$table->boolean('is_active')->default(true);` | `TINYINT(1)` | Préfixe `is_`, `has_`, `can_`, `allow_` |
| Enums métier | `$table->string('status', 32);` (ou `enum` si strictement figé) | `VARCHAR(32)` + `CHECK` ou `ENUM` | Préférer `VARCHAR(32)` + contrainte/PHP Backed Enum pour faciliter l'évolution sans `ALTER TABLE` bloquant |
| Horodatages précis (cutoff, snapshots, sync) | `$table->dateTime('collected_at', 3);` | `DATETIME(3)` | Strictement UTC |
| Horodatages standards | `$table->timestamp('created_at')->nullable();` | `TIMESTAMP` | Strictement UTC (`DB_TIMEZONE=+00:00`) |
| Données structurées variables | `$table->json('parameters_json');` | `JSON` | Suffixe `_json` obligatoire |

### Configuration MySQL & Laravel pour l'UTC Strict
- `config/app.php` : `'timezone' => 'UTC'`
- `config/database.php` (connexion `mysql`) : `'timezone' => '+00:00'`
- Engine explicitement défini : `$table->engine = 'InnoDB';`, `$table->charset = 'utf8mb4';`, `$table->collation = 'utf8mb4_unicode_ci';`.

---

## 4. Bonnes Pratiques Zero-Downtime en Production

Toute modification de schéma sur un environnement `staging` ou `production` existant suit le patron **Expand & Contract** :

1. **Jamais modifier une migration déjà déployée** : Toujours créer une nouvelle migration incrémentale.
2. **Ajout de colonne** : Ajouter d'abord la colonne comme `nullable()` ou avec une valeur par défaut constante (MySQL 8 utilise `ALGORITHM=INSTANT` sans verrouiller la table).
3. **Renommage ou changement de type de colonne** :
   - Phase 1 (*Expand*) : Ajouter la nouvelle colonne, déployer le code en double écriture, backfiller par lots de 1 000 lignes via une commande Artisan dédiée (jamais un gros `UPDATE` dans une migration).
   - Phase 2 (*Switch*) : Basculer les lectures sur la nouvelle colonne.
   - Phase 3 (*Contract*) : Supprimer l'ancienne colonne dans un déploiement ultérieur.
4. **Création d'index sur tables volumineuses (`odds_snapshots`, `backtest_bets`, `audit_logs`)** : Utiliser `ALGORITHM=INPLACE, LOCK=NONE` lorsque supporté par MySQL 8 afin de ne pas bloquer les écritures.
5. **Méthode `down()` réversible** : Toute migration doit implémenter un `down()` propre et testé en CI (`php artisan migrate:fresh` et `php artisan migrate:rollback --step=1`).
6. **Aucune requête métier lourde dans une migration** : Les migrations modifient exclusivement le DDL (structure). Les migrations de données passent par des commandes Artisan idempotentes et reprises sur erreur.

---

## 5. Stratégie de Seeders : Séparation Absolue Prod vs Dev

Les seeders sont scindés en deux classes hermétiquement séparées dans `backend/database/seeders/` :

### 5.1 `CoreSeeder` (Sûr en Production, Idempotent)
Exécutable à chaque déploiement via `php artisan db:seed --class=CoreSeeder` (`updateOrCreate` / `upsert` uniquement) :
- `RolesAndPermissionsSeeder` : Rôles (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`) et permissions RBAC canoniques.
- `PlansAndFeaturesSeeder` : Plans SaaS (`FREE`, `PRO`, `ELITE`, `ENTERPRISE`) et matrice de quotas `plan_features`.
- `SportsCatalogCoreSeeder` : Sports majeurs (`FOOTBALL`, `BASKETBALL`, `TENNIS`, etc.) et marchés standards (`1X2`, `OVER_UNDER`, `BTTS`, `DOUBLE_CHANCE`, `ASIAN_HANDICAP`) + leurs `market_selections` canoniques.
- `BadgesAndLearningCoreSeeder` : Badges pédagogiques de base et objectifs d'apprentissage.
- `SystemSettingsCoreSeeder` : Paramètres globaux initiaux (`prematch_cutoff_seconds`, `virtual_currency_default`, etc.).
- `ContentPagesCoreSeeder` : Mentions légales, charte « 100 % virtuel / jeu responsable » et guides d'aide initiaux (FR/EN).

### 5.2 `SyntheticDevSeeder` (Développement & Tests Uniquement — BLOQUÉ EN PRODUCTION)
Peuple un jeu de données réaliste mais **explicitement marqué `data_origin = 'synthetic_dev'`** (pays, ligues fictives ou échantillons synthétiques, équipes, matchs passés et à venir, `odds_snapshots` synthétiques, comptes de démonstration, portefeuilles, tickets et un backtest pré-calculé).

**Garde de sécurité obligatoire en tête de `SyntheticDevSeeder::run()`** :
```php
<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use RuntimeException;

final class SyntheticDevSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->environment(['production', 'prod'])) {
            throw new RuntimeException(
                'SECURITY BLOCK: SyntheticDevSeeder ne peut jamais etre execute en production.'
            );
        }

        // Execution des sub-seeders avec data_origin = DataOriginEnum::SYNTHETIC_DEV
    }
}
```

### 5.3 Règles de Vérification CI sur les Migrations et Seeders
- La pipeline CI exécute systématiquement :
  1. `php artisan migrate:fresh --seed` (exécute `CoreSeeder` + `SyntheticDevSeeder` sur MySQL 8 de test).
  2. Un test vérifiant que `SyntheticDevSeeder` lève bien une `RuntimeException` lorsque `APP_ENV=production`.
  3. Un test d'architecture inspectant `INFORMATION_SCHEMA.COLUMNS` pour confirmer l'absence totale de colonnes `FLOAT`/`DOUBLE` sur les tables financières, de cotes et de métriques quantitatives.
