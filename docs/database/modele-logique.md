# Modèle Logique de Données (MLD) — BETLAB

> **SGBD** : MySQL 8.0 · Moteur `InnoDB` · Charset `utf8mb4` · Collation `utf8mb4_unicode_ci` · Timezone `+00:00` (UTC)  
> **Périmètre** : Spécification relationnelle complète des **62 tables** couvrant les 11 domaines du monolithe modulaire.

---

## 1. Conventions Relationnelles Globales

- **Clé primaire interne (`PK`)** : `id BIGINT UNSIGNED AUTO_INCREMENT` sur toutes les tables (sauf clé composite imposée par le partitionnement MySQL sur `odds_snapshots` et `backtest_bets`).
- **Clé publique / Sync (`UUID`)** : `uuid CHAR(36) NOT NULL UNIQUE` sur toutes les entités exposées par l'API REST ou créables hors ligne.
- **Précision numérique** : `DECIMAL(15,2)` pour tous les montants virtuels et montants de facturation SaaS ; `DECIMAL(10,4)` pour les cotes, probabilités et métriques quantitatives. Zéro `FLOAT`/`DOUBLE`.
- **Politiques `ON DELETE` / `ON UPDATE`** :
  - `ON UPDATE CASCADE` interdit sur les PK auto-incrémentées (`ON UPDATE RESTRICT` par défaut).
  - `ON DELETE RESTRICT` sur les entités financières, comptables, sportives référentielles et historiques afin d'empêcher toute perte accidentelle de données d'audit ou de backtest.
  - `ON DELETE CASCADE` uniquement sur les entités strictement dépendantes sans valeur autonome (ex. `user_profiles`, `user_preferences`, `role_permissions`, `strategy_conditions`).
  - `ON DELETE SET NULL` sur les références contextuelles optionnelles (ex. `stadium_id`, `actor_user_id` dans `audit_logs`, `coupon_id`).

---

## 2. Domaine 1 : `Identity` (9 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`users`** | `id` | — | `uq_users_uuid (uuid)`, `uq_users_email (email)` | `idx_users_status_created (status, created_at)`, `idx_users_deleted_at (deleted_at)` |
| **`user_profiles`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`) | `uq_user_profiles_user_id (user_id)`, `uq_user_profiles_username (username)` | `idx_user_profiles_country (country_code)` |
| **`user_preferences`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`) | `uq_user_preferences_user_id (user_id)` | — |
| **`user_devices`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`) | `uq_user_devices_device_uuid (device_uuid)` | `idx_user_devices_user_active (user_id, is_active)`, `idx_user_devices_push_token (push_token(191))` |
| **`roles`** | `id` | — | `uq_roles_code (code)` | — |
| **`permissions`** | `id` | — | `uq_permissions_code (code)` | `idx_permissions_domain (domain)` |
| **`role_permissions`** | `(role_id, permission_id)` | `role_id -> roles.id` (`ON DELETE CASCADE`)<br>`permission_id -> permissions.id` (`ON DELETE CASCADE`) | PK composite | `idx_role_permissions_permission (permission_id)` |
| **`user_roles`** | `(user_id, role_id)` | `user_id -> users.id` (`ON DELETE CASCADE`)<br>`role_id -> roles.id` (`ON DELETE RESTRICT`)<br>`assigned_by -> users.id` (`ON DELETE SET NULL`) | PK composite | `idx_user_roles_role (role_id)` |
| **`personal_access_tokens`** | `id` | `tokenable_id` (standard Sanctum)<br>`user_device_id -> user_devices.id` (`ON DELETE CASCADE`, nullable) | `uq_pat_token (token)` | `idx_pat_tokenable (tokenable_type, tokenable_id)`, `idx_pat_expires (expires_at)` |

---

## 3. Domaine 2 : `Subscription` (9 tables — Facturation SaaS uniquement)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`plans`** | `id` | — | `uq_plans_uuid (uuid)`, `uq_plans_code (code)` | `idx_plans_active_order (is_active, sort_order)` |
| **`plan_features`** | `id` | `plan_id -> plans.id` (`ON DELETE CASCADE`) | `uq_plan_features_plan_key (plan_id, feature_key)` | `idx_plan_features_key (feature_key)` |
| **`payment_providers`** | `id` | — | `uq_payment_providers_code (code)` | `idx_payment_providers_active (is_active)` |
| **`subscriptions`** | `id` | `user_id -> users.id` (`ON DELETE RESTRICT`)<br>`plan_id -> plans.id` (`ON DELETE RESTRICT`)<br>`payment_provider_id -> payment_providers.id` (`ON DELETE RESTRICT`, nullable) | `uq_subscriptions_uuid (uuid)`, `uq_subscriptions_provider_ext (payment_provider_id, external_subscription_id)` | `idx_subscriptions_user_status (user_id, status)`, `idx_subscriptions_ends_at (current_period_end, status)` |
| **`subscription_transactions`** | `id` | `subscription_id -> subscriptions.id` (`ON DELETE RESTRICT`)<br>`user_id -> users.id` (`ON DELETE RESTRICT`)<br>`payment_provider_id -> payment_providers.id` (`ON DELETE RESTRICT`) | `uq_sub_tx_uuid (uuid)`, `uq_sub_tx_provider_ext (payment_provider_id, external_transaction_id)` | `idx_sub_tx_user_created (user_id, created_at DESC)`, `idx_sub_tx_status (status)` |
| **`invoices`** | `id` | `user_id -> users.id` (`ON DELETE RESTRICT`)<br>`subscription_id -> subscriptions.id` (`ON DELETE RESTRICT`)<br>`subscription_transaction_id -> subscription_transactions.id` (`ON DELETE SET NULL`, nullable) | `uq_invoices_uuid (uuid)`, `uq_invoices_number (invoice_number)` | `idx_invoices_user_issued (user_id, issued_at DESC)`, `idx_invoices_status (status)` |
| **`coupons`** | `id` | — | `uq_coupons_uuid (uuid)`, `uq_coupons_code (code)` | `idx_coupons_active_dates (is_active, valid_from, valid_until)` |
| **`coupon_redemptions`** | `id` | `coupon_id -> coupons.id` (`ON DELETE RESTRICT`)<br>`user_id -> users.id` (`ON DELETE RESTRICT`)<br>`subscription_id -> subscriptions.id` (`ON DELETE RESTRICT`) | `uq_coupon_redemptions_user_sub (coupon_id, user_id, subscription_id)` | `idx_coupon_redemptions_user (user_id, redeemed_at)` |
| **`payment_webhooks`** | `id` | `payment_provider_id -> payment_providers.id` (`ON DELETE RESTRICT`) | `uq_payment_webhooks_provider_evt (payment_provider_id, external_event_id)` | `idx_payment_webhooks_status_created (status, created_at)` |

---

## 4. Domaine 3 : `Sports` (11 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`sports`** | `id` | — | `uq_sports_code (code)`, `uq_sports_slug (slug)` | `idx_sports_active_order (is_active, sort_order)` |
| **`countries`** | `id` | — | `uq_countries_iso2 (iso_alpha2)`, `uq_countries_iso3 (iso_alpha3)` | `idx_countries_name (name)` |
| **`competitions`** | `id` | `sport_id -> sports.id` (`ON DELETE RESTRICT`)<br>`country_id -> countries.id` (`ON DELETE SET NULL`, nullable) | `uq_competitions_uuid (uuid)`, `uq_competitions_sport_slug (sport_id, slug)`, `uq_competitions_provider_ext (provider_code, external_id)` | `idx_competitions_sport_active (sport_id, is_active, tier)`, `idx_competitions_origin (data_origin)` |
| **`seasons`** | `id` | `competition_id -> competitions.id` (`ON DELETE RESTRICT`) | `uq_seasons_comp_name (competition_id, name)`, `uq_seasons_provider_ext (provider_code, external_id)` | `idx_seasons_comp_current (competition_id, is_current)`, `idx_seasons_dates (start_date, end_date)` |
| **`stadiums`** | `id` | `country_id -> countries.id` (`ON DELETE SET NULL`, nullable) | `uq_stadiums_provider_ext (provider_code, external_id)` | `idx_stadiums_name (name)` |
| **`teams`** | `id` | `sport_id -> sports.id` (`ON DELETE RESTRICT`)<br>`country_id -> countries.id` (`ON DELETE SET NULL`, nullable)<br>`stadium_id -> stadiums.id` (`ON DELETE SET NULL`, nullable) | `uq_teams_uuid (uuid)`, `uq_teams_provider_ext (provider_code, external_id)` | `idx_teams_sport_name (sport_id, name)`, `idx_teams_origin (data_origin)` |
| **`players`** | `id` | `team_id -> teams.id` (`ON DELETE SET NULL`, nullable)<br>`country_id -> countries.id` (`ON DELETE SET NULL`, nullable) | `uq_players_uuid (uuid)`, `uq_players_provider_ext (provider_code, external_id)` | `idx_players_team_active (team_id, is_active)` |
| **`matches`** | `id` | `sport_id -> sports.id` (`ON DELETE RESTRICT`)<br>`competition_id -> competitions.id` (`ON DELETE RESTRICT`)<br>`season_id -> seasons.id` (`ON DELETE RESTRICT`)<br>`stadium_id -> stadiums.id` (`ON DELETE SET NULL`, nullable)<br>`home_team_id -> teams.id` (`ON DELETE RESTRICT`)<br>`away_team_id -> teams.id` (`ON DELETE RESTRICT`) | `uq_matches_uuid (uuid)`, `uq_matches_provider_ext (provider_code, external_id)` | `idx_matches_kickoff_status (kickoff_at, status)`, `idx_matches_comp_season_kickoff (competition_id, season_id, kickoff_at)`, `idx_matches_home_kickoff (home_team_id, kickoff_at)`, `idx_matches_away_kickoff (away_team_id, kickoff_at)`, `idx_matches_status_finished (status, finished_at)`, `idx_matches_updated (updated_at)`<br>`CHECK (home_team_id <> away_team_id)` |
| **`match_statistics`** | `id` | `match_id -> matches.id` (`ON DELETE CASCADE`)<br>`team_id -> teams.id` (`ON DELETE RESTRICT`) | `uq_match_stats_match_team_period (match_id, team_id, period)` | `idx_match_stats_team_recorded (team_id, recorded_at)` |
| **`team_season_standings`** | `id` | `season_id -> seasons.id` (`ON DELETE CASCADE`)<br>`team_id -> teams.id` (`ON DELETE RESTRICT`) | `uq_standings_season_team_asof (season_id, team_id, as_of_date)` | `idx_standings_season_asof_rank (season_id, as_of_date, position)` |
| **`data_provider_sync_logs`** | `id` | — | `uq_provider_sync_uuid (uuid)` | `idx_provider_sync_code_started (provider_code, started_at DESC)`, `idx_provider_sync_status (status)` |

---

## 5. Domaine 4 : `Odds` (5 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`bookmakers`** | `id` | — | `uq_bookmakers_code (code)` | `idx_bookmakers_active (is_active)` |
| **`odds_providers`** | `id` | — | `uq_odds_providers_code (code)` | `idx_odds_providers_active (is_active)` |
| **`markets`** | `id` | `sport_id -> sports.id` (`ON DELETE RESTRICT`, nullable si multi-sport) | `uq_markets_sport_code (sport_id, code)` | `idx_markets_category_active (category, is_active)` |
| **`market_selections`** | `id` | `market_id -> markets.id` (`ON DELETE CASCADE`) | `uq_market_selections_mkt_code (market_id, code, line_value)` | `idx_market_selections_market (market_id)` |
| **`odds_snapshots`** | `(id, collected_at)` *(partitionné)* | Relations logiques vers `matches.id`, `bookmakers.id`, `odds_providers.id`, `markets.id`, `market_selections.id` *(voir §11 Partitionnement)* | `uq_odds_snapshots_uuid_at (uuid, collected_at)` | **`idx_odds_match_mkt_sel_at (match_id, market_id, market_selection_id, collected_at DESC)`**, `idx_odds_match_bm_at (match_id, bookmaker_id, collected_at DESC)`, `idx_odds_closing (match_id, is_closing_line, market_id)`, `idx_odds_origin_at (data_origin, collected_at)`<br>`CHECK (odds_value >= 1.0001)` |

---

## 6. Domaines 5 & 6 : `Bankroll` & `Simulation` (6 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`portfolios`** | `id` | `user_id -> users.id` (`ON DELETE RESTRICT`) | `uq_portfolios_uuid (uuid)` | `idx_portfolios_user_default (user_id, is_default)`, `idx_portfolios_user_updated (user_id, updated_at)`<br>`CHECK (initial_balance > 0 AND current_balance >= 0)` |
| **`portfolio_transactions`** | `id` | `portfolio_id -> portfolios.id` (`ON DELETE RESTRICT`)<br>`user_id -> users.id` (`ON DELETE RESTRICT`)<br>`betting_ticket_id -> betting_tickets.id` (`ON DELETE RESTRICT`, nullable) | `uq_portfolio_tx_uuid (uuid)`, `uq_portfolio_tx_idempotency (portfolio_id, idempotency_key)` | `idx_portfolio_tx_port_created (portfolio_id, created_at DESC, id DESC)`, `idx_portfolio_tx_ticket (betting_ticket_id)` |
| **`betting_tickets`** | `id` | `user_id -> users.id` (`ON DELETE RESTRICT`)<br>`portfolio_id -> portfolios.id` (`ON DELETE RESTRICT`) | `uq_tickets_uuid (uuid)` | `idx_tickets_user_status_created (user_id, status, created_at DESC)`, `idx_tickets_portfolio_status (portfolio_id, status)`, `idx_tickets_user_updated (user_id, updated_at)`, `idx_tickets_origin_status (placement_source, status)`<br>`CHECK (stake_amount > 0 AND combined_odds >= 1.0000)` |
| **`ticket_selections`** | `id` | `betting_ticket_id -> betting_tickets.id` (`ON DELETE CASCADE`)<br>`match_id -> matches.id` (`ON DELETE RESTRICT`)<br>`market_id -> markets.id` (`ON DELETE RESTRICT`)<br>`market_selection_id -> market_selections.id` (`ON DELETE RESTRICT`)<br>`odds_snapshot_id` (`BIGINT UNSIGNED NULL`, référence sans FK physique si `odds_snapshots` partitionné) | `uq_ticket_sel_uuid (uuid)`, `uq_ticket_sel_ticket_match_mkt (betting_ticket_id, match_id, market_id, market_selection_id)` | `idx_ticket_sel_match_status (match_id, result_status)`, `idx_ticket_sel_ticket (betting_ticket_id)` |
| **`virtual_bets`** | `id` | `betting_ticket_id -> betting_tickets.id` (`ON DELETE CASCADE`)<br>`portfolio_id -> portfolios.id` (`ON DELETE RESTRICT`)<br>`user_id -> users.id` (`ON DELETE RESTRICT`) | `uq_virtual_bets_uuid (uuid)` | `idx_virtual_bets_ticket (betting_ticket_id)`, `idx_virtual_bets_portfolio_status (portfolio_id, status, settled_at)` |
| **`ticket_settlements`** | `id` | `betting_ticket_id -> betting_tickets.id` (`ON DELETE RESTRICT`)<br>`settled_by_user_id -> users.id` (`ON DELETE SET NULL`, nullable si auto) | `uq_settlements_uuid (uuid)`, `uq_settlements_ticket (betting_ticket_id)` | `idx_settlements_settled_at (settled_at DESC)`, `idx_settlements_outcome (final_status)` |

---

## 7. Domaines 7 & 8 : `Strategy` & `Backtesting` (8 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`strategies`** | `id` | `user_id -> users.id` (`ON DELETE RESTRICT`)<br>`sport_id -> sports.id` (`ON DELETE RESTRICT`) | `uq_strategies_uuid (uuid)` | `idx_strategies_user_active (user_id, is_active, updated_at DESC)`, `idx_strategies_public_template (is_template, sport_id)` |
| **`strategy_condition_groups`** | `id` | `strategy_id -> strategies.id` (`ON DELETE CASCADE`)<br>`parent_group_id -> strategy_condition_groups.id` (`ON DELETE CASCADE`, nullable) | — | `idx_scg_strategy_order (strategy_id, parent_group_id, sort_order)` |
| **`strategy_conditions`** | `id` | `condition_group_id -> strategy_condition_groups.id` (`ON DELETE CASCADE`) | — | `idx_sc_group_order (condition_group_id, sort_order)`, `idx_sc_field (field_code)` |
| **`strategy_runs`** | `id` | `strategy_id -> strategies.id` (`ON DELETE RESTRICT`)<br>`user_id -> users.id` (`ON DELETE RESTRICT`) | `uq_strategy_runs_uuid (uuid)` | `idx_runs_user_status_created (user_id, status, created_at DESC)`, `idx_runs_strategy_created (strategy_id, created_at DESC)`, `idx_runs_status_queued (status, queued_at)` |
| **`backtest_results`** | `id` | `strategy_run_id -> strategy_runs.id` (`ON DELETE CASCADE`) | `uq_bt_results_run (strategy_run_id)` | `idx_bt_results_yield_roi (yield_percent DESC, roi_percent DESC)` |
| **`backtest_bets`** | `(id, strategy_run_id)` *(partitionné par HASH)* | Relation logique `strategy_run_id -> strategy_runs.id`, `match_id -> matches.id`, `market_id -> markets.id`, `market_selection_id -> market_selections.id` *(voir §11)* | — | **`idx_bt_bets_run_placed (strategy_run_id, placed_at ASC, id ASC)`**, `idx_bt_bets_run_window (strategy_run_id, wf_window_index, outcome)`, `idx_bt_bets_match (match_id)` |
| **`strategy_comparisons`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`) | `uq_strat_comp_uuid (uuid)` | `idx_strat_comp_user_created (user_id, created_at DESC)` |
| **`strategy_comparison_items`** | `id` | `strategy_comparison_id -> strategy_comparisons.id` (`ON DELETE CASCADE`)<br>`strategy_id -> strategies.id` (`ON DELETE RESTRICT`)<br>`strategy_run_id -> strategy_runs.id` (`ON DELETE RESTRICT`) | `uq_strat_comp_items_run (strategy_comparison_id, strategy_run_id)` | `idx_strat_comp_items_order (strategy_comparison_id, sort_order)` |

---

## 8. Domaine 9 : `Gamification` (6 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`challenges`** | `id` | `sport_id -> sports.id` (`ON DELETE SET NULL`, nullable) | `uq_challenges_uuid (uuid)`, `uq_challenges_slug (slug)` | `idx_challenges_status_dates (status, starts_at, ends_at)` |
| **`challenge_entries`** | `id` | `challenge_id -> challenges.id` (`ON DELETE CASCADE`)<br>`user_id -> users.id` (`ON DELETE RESTRICT`)<br>`portfolio_id -> portfolios.id` (`ON DELETE RESTRICT`) | `uq_challenge_entries_ch_user (challenge_id, user_id)` | `idx_challenge_entries_rank (challenge_id, current_rank ASC)`, `idx_challenge_entries_score (challenge_id, score_value DESC)` |
| **`badges`** | `id` | — | `uq_badges_code (code)` | `idx_badges_category_active (category, is_active)` |
| **`user_badges`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`)<br>`badge_id -> badges.id` (`ON DELETE RESTRICT`) | `uq_user_badges_user_badge (user_id, badge_id)` | `idx_user_badges_earned (user_id, earned_at DESC)` |
| **`learning_objectives`** | `id` | — | `uq_learning_obj_code (code)` | `idx_learning_obj_level_order (difficulty_level, sort_order)` |
| **`user_learning_progress`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`)<br>`learning_objective_id -> learning_objectives.id` (`ON DELETE CASCADE`) | `uq_user_learning_user_obj (user_id, learning_objective_id)` | `idx_user_learning_status (user_id, status)` |

---

## 9. Domaine 10 : `Synchronization` (3 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`sync_devices`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`)<br>`user_device_id -> user_devices.id` (`ON DELETE CASCADE`) | `uq_sync_devices_device_uuid (device_uuid)`, `uq_sync_devices_user_dev (user_device_id)` | `idx_sync_devices_user_last (user_id, last_synced_at DESC)` |
| **`sync_operations`** | `id` | `user_id -> users.id` (`ON DELETE RESTRICT`)<br>`sync_device_id -> sync_devices.id` (`ON DELETE RESTRICT`) | **`uq_sync_ops_user_idempotency (user_id, idempotency_key)`** | `idx_sync_ops_user_client_uuid (user_id, entity_type, client_uuid)`, `idx_sync_ops_status_received (status, server_received_at)` |
| **`sync_logs`** | `id` | `user_id -> users.id` (`ON DELETE SET NULL`, nullable)<br>`sync_device_id -> sync_devices.id` (`ON DELETE SET NULL`, nullable) | `uq_sync_logs_batch_id (batch_id)` | `idx_sync_logs_device_created (sync_device_id, created_at DESC)`, `idx_sync_logs_outcome (outcome, created_at)` |

---

## 10. Domaine 11 : `Administration` (5 tables)

| Table | PK | Clés Étrangères (FK) & Règles | Contraintes `UNIQUE` | Index Composites & Stratégiques |
|---|---|---|---|---|
| **`audit_logs`** | `id` | `actor_user_id -> users.id` (`ON DELETE SET NULL`, nullable) | `uq_audit_logs_uuid (uuid)` | `idx_audit_actor_created (actor_user_id, created_at DESC)`, `idx_audit_entity (entity_type, entity_uuid)`, `idx_audit_action_created (action, created_at DESC)`, `idx_audit_correlation (correlation_id)` |
| **`system_settings`** | `id` | `updated_by_user_id -> users.id` (`ON DELETE SET NULL`, nullable) | `uq_system_settings_key (setting_key)` | `idx_system_settings_group (setting_group, is_public)` |
| **`notifications`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`) | `uq_notifications_uuid (uuid)` | `idx_notifications_user_unread (user_id, read_at, created_at DESC)`, `idx_notifications_type (type, created_at)` |
| **`user_activities`** | `id` | `user_id -> users.id` (`ON DELETE CASCADE`) | — | `idx_user_activities_user_at (user_id, occurred_at DESC)`, `idx_user_activities_type (activity_type, occurred_at)` |
| **`content_pages`** | `id` | `author_user_id -> users.id` (`ON DELETE SET NULL`, nullable) | `uq_content_pages_slug_locale (slug, locale)` | `idx_content_pages_pub (is_published, category, locale)` |

---

## 11. Stratégie de Partitionnement (`odds_snapshots` & `backtest_bets`)

MySQL 8 impose que toute table partitionnée inclue la colonne de partitionnement dans chaque clé primaire et contrainte unique, et interdit les clés étrangères physiques (`FOREIGN KEY`) sur les tables partitionnées. L'intégrité référentielle sur ces deux tables volumineuses est donc garantie par le domaine applicatif + tests d'intégrité planifiés.

### 11.1 Partitionnement de `odds_snapshots`
- **Type** : `PARTITION BY RANGE COLUMNS (collected_at)` (1 partition par mois calendaire, ex. `p_2026_01`, `p_2026_02`, ..., `p_max`).
- **Index clé pour le Point-in-Time Backtesting** :
  ```sql
  INDEX idx_odds_match_mkt_sel_at (match_id, market_id, market_selection_id, collected_at DESC)
  ```
  Une requête de recherche de cote pré-match :
  ```sql
  SELECT odds_value, collected_at
  FROM odds_snapshots
  WHERE match_id = ? AND market_id = ? AND market_selection_id = ?
    AND collected_at <= ?
  ORDER BY collected_at DESC
  LIMIT 1;
  ```
  bénéficie à la fois du **partition pruning** (ne scanne que le mois du match) et d'un **index range scan** ultra-rapide (< 2 ms).
- **Maintenance** : Une commande Artisan planifiée mensuellement (`db:ensure-odds-partitions`) crée les partitions à M+3 avant échéance et peut détacher/archiver vers S3 les partitions anciennes si nécessaire.

### 11.2 Partitionnement de `backtest_bets`
- **Type** : `PARTITION BY HASH (strategy_run_id) PARTITIONS 32` (répartition uniforme entre runs, permettant des insertions batch parallèles par plusieurs workers `backtesting` sans contention sur un même B-Tree).
- **Index clé pour la pagination et la courbe d'équité** :
  ```sql
  INDEX idx_bt_bets_run_placed (strategy_run_id, placed_at ASC, id ASC)
  ```
- **Rétention** : Les runs `EXPIRED` ou dépassant la fenêtre de conservation du plan `FREE` voient leurs lignes `backtest_bets` purgées par lots (`DELETE ... WHERE strategy_run_id = ? LIMIT 5000`) tout en conservant le résumé `backtest_results`.

---

## 12. Stratégie de Verrouillage et Concurrence (ACID & Locks)

| Scénario Concurrent | Mécanisme de Verrouillage | Ordre d'Acquisition des Verrous (Anti-Deadlock) |
|---|---|---|
| **Placement simultané de 2 tickets sur le même portefeuille (Web + Mobile)** | Transaction MySQL `READ COMMITTED` + `SELECT id, current_balance FROM portfolios WHERE id = ? FOR UPDATE` | 1. `portfolios` (par `id ASC`) → 2. `betting_tickets` (`INSERT`) → 3. `ticket_selections` & `virtual_bets` (`INSERT`) → 4. `portfolio_transactions` (`INSERT`) → 5. `portfolios` (`UPDATE current_balance`). |
| **Règlement automatique d'un match fini (`SettleMatchTicketsAction`)** | Verrou distribué Redis `settlement:match:{matchId}` (TTL 120 s) + par ticket : `SELECT ... FROM betting_tickets WHERE id = ? FOR UPDATE` puis `SELECT ... FROM portfolios WHERE id = ? FOR UPDATE` | Toujours verrouiller `betting_tickets` puis `portfolios` dans un ordre constant ; vérifier `ticket.status === 'OPEN'` sous verrou avant de créer `ticket_settlements` (`UNIQUE betting_ticket_id`). |
| **Rejeu réseau d'un batch `POST /api/v1/sync`** | Verrou court Redis `sync:idemp:{userId}:{idempotencyKey}` + `UNIQUE (user_id, idempotency_key)` sur `sync_operations` | En cas de collision, la seconde requête lit directement `sync_operations.response_payload_json` sans muter le ledger. |
| **Modification concurrente d'une stratégie (Web + Mobile)** | Verrouillage optimiste (`version INT UNSIGNED`) : `UPDATE strategies SET ..., version = version + 1 WHERE id = ? AND version = ?` | Si `affected_rows === 0`, le serveur renvoie `409 CONFLICT` (ou statut `CONFLICT` dans le batch sync) avec l'état serveur courant. |
| **Incrémentation d'utilisation de coupon (`coupons.redemptions_count`)** | `UPDATE coupons SET redemptions_count = redemptions_count + 1 WHERE id = ? AND (max_redemptions IS NULL OR redemptions_count < max_redemptions)` | Garantit atomiquement qu'un coupon limité à 100 utilisations ne peut jamais être consommé 101 fois. |
