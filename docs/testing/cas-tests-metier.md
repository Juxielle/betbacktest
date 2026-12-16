# Cas de Tests Métier Critiques — BETLAB

> **Référence** : Couverture exhaustive des **14 scénarios métier critiques obligatoires** (Section 22 de la spécification BETLAB) étendue à **32 cas de tests formels (`TC-001` à `TC-032`)**.  
> **Règles de précision** : Montants en `DECIMAL(15,2)` (arrondi `HALF_UP` bancaire explicite ou troncature documentée à 2 décimales), cotes et multiplicateurs en `DECIMAL(10,4)`, calculs intermédiaires via `bcmath` (échelle interne `8` décimales avant arrondi final). **Zéro `FLOAT`**.  
> **Règle métier absolue** : Plateforme strictement virtuelle — aucun argent réel.

---

## 1. Index de Traçabilité des 14 Scénarios Critiques Obligatoires

| # Spec | Exigence Critique Obligatoire | Cas de Tests Associés | Priorité |
| :---: | :--- | :--- | :---: |
| **1** | La mise ne peut jamais dépasser le solde disponible | `TC-001`, `TC-002` | **P0** |
| **2** | Un ticket validé ne peut jamais être modifié librement | `TC-003`, `TC-004` | **P0** |
| **3** | Un snapshot de cote enregistré ne change jamais rétroactivement | `TC-005`, `TC-006` | **P0** |
| **4** | Un match terminé ou déjà commencé ne peut recevoir un pari pré-match | `TC-007`, `TC-008` | **P0** |
| **5** | Un ticket gagnant est réglé correctement (solde + ledger + PnL) | `TC-009` | **P0** |
| **6** | Un ticket perdant est réglé correctement | `TC-010` | **P0** |
| **7** | Un pari remboursé/annulé (`void`) restitue la mise (y compris recalcul combiné) | `TC-011`, `TC-012`, `TC-013` | **P0** |
| **8** | Cote totale et gain potentiel d'un ticket combiné calculés exactement (`DECIMAL`) | `TC-014`, `TC-015` | **P0** |
| **9** | Un utilisateur Free ne peut accéder aux fonctionnalités Pro/Premium (`403`) | `TC-016`, `TC-017`, `TC-018` | **P0** |
| **10** | Une opération mobile synchronisée n'est jamais traitée/débitée deux fois | `TC-019`, `TC-020` | **P0** |
| **11** | Un backtest n'utilise jamais de données futures ni de cotes post-kickoff | `TC-021`, `TC-022`, `TC-023` | **P0** |
| **12** | ROI et Yield calculés avec exactitude mathématique | `TC-024`, `TC-025` | **P0** |
| **13** | Max Drawdown (absolu et pourcentage) calculé exactement sur la courbe d'équité | `TC-026`, `TC-027` | **P0** |
| **14** | Des opérations concurrentes ne produisent jamais un solde négatif ou incohérent | `TC-028`, `TC-029` | **P0** |
| *Ext.* | Sécurité de données (`synthetic_dev`), RBAC, Quotas, Reset Bankroll | `TC-030`, `TC-031`, `TC-032` | **P1** |

---

## 2. Scénarios Critiques de Gestion de Bankroll & Validation de Tickets

### `TC-001` — Rejet d'une mise supérieure au solde disponible *(Critique #1)*
- **Préconditions** :
  - Utilisateur `user_pro_01` authentifié, bankroll virtuelle `bk_01` active : `initial_balance = 1000.00`, `current_balance = 150.00`.
  - Match `m_101` au statut `scheduled`, `kickoff_at = 2026-06-15T18:00:00Z` (horloge figée à `2026-06-15T12:00:00Z`).
  - Snapshot `snap_101` (`selection = HOME`, `odds = 2.1500`, `captured_at = 2026-06-15T11:55:00Z`).
- **Entrées** : `POST /api/v1/tickets` avec `bankroll_id = bk_01`, `stake = "150.01"`, `selections = [{ match_id: m_101, odds_snapshot_id: snap_101 }]`.
- **Sorties attendues** :
  - Statut HTTP `422 Unprocessable Entity`, `error.code = "INSUFFICIENT_VIRTUAL_BALANCE"`.
  - `bankrolls.current_balance` demeure strictement égal à `150.00`.
  - Aucune ligne créée dans `tickets`, `ticket_selections`, ni `bankroll_transactions`.

### `TC-002` — Rejet des mises nulles, négatives ou hors précision décimale *(Critique #1)*
- **Préconditions** : Bankroll `bk_01` avec `current_balance = 1000.00`.
- **Entrées (dataset paramétré)** : `stake` ∈ `["0.00", "-10.00", "10.005", "NaN", "1000.0001"]`.
- **Sorties attendues** :
  - Statut HTTP `422 Unprocessable Entity` (`VALIDATION_ERROR`).
  - Solde inchangé à `1000.00`, aucune transaction ledger.

### `TC-003` — Immutabilité d'un ticket validé via API REST *(Critique #2)*
- **Préconditions** : Ticket `tkt_201` déjà au statut `validated` (`stake = 50.00`, `total_odds = 1.8500`, `locked_at = 2026-06-15T12:00:00Z`).
- **Entrées** :
  - `PATCH /api/v1/tickets/tkt_201` tentant de modifier `stake = "100.00"`, ou `selections`, ou `total_odds = "2.5000"`.
  - `DELETE /api/v1/tickets/tkt_201`.
- **Sorties attendues** :
  - Statut HTTP `409 Conflict` (`error.code = "TICKET_IMMUTABLE_ONCE_VALIDATED"`) ou `405 Method Not Allowed` si route absente.
  - Les champs `stake`, `total_odds`, `potential_payout`, `status` et `ticket_selections` restent strictement inchangés en base.
  - Une entrée d'audit ou log applicatif trace la tentative rejetée.

### `TC-004` — Immutabilité au niveau du domaine / modèle (garde-fou interne) *(Critique #2)*
- **Préconditions** : Instance Eloquent `Ticket` chargée avec `status = 'validated'`.
- **Entrées** : Tentative programmatique de mise à jour directe `$ticket->update(['stake' => '250.00'])` en dehors du `TicketSettlementService`.
- **Sorties attendues** :
  - Levée de l'exception métier `ImmutableTicketException`.
  - Seule la transition d'état autorisée (`validated -> won | lost | void | cashout_simulated`) par le service de règlement est permise, sans jamais altérer `stake` ni `total_odds` d'origine (le recalcul `void` stocke `effective_odds` sans effacer `original_odds`).

### `TC-005` — Immutabilité rétroactive d'un snapshot de cote sur ticket validé *(Critique #3)*
- **Préconditions** :
  - Match `m_102` (`scheduled`). Snapshot initial `snap_A` (`odds = 2.4000`, `captured_at = 2026-06-15T10:00:00Z`).
  - Ticket `tkt_202` validé avec `snap_A` (`stake = 100.00`, `total_odds = 2.4000`, `potential_payout = 240.00`).
- **Entrées** :
  1. Ingestion d'une mise à jour de cotes du fournisseur à `11:00:00Z` faisant passer la cote de `2.4000` à `1.7500`.
  2. Tentative de `UPDATE odds_snapshots SET odds = 1.7500 WHERE id = snap_A`.
- **Sorties attendues** :
  - L'ingestion crée un **nouveau** snapshot `snap_B` (`odds = 1.7500`, `captured_at = 2026-06-15T11:00:00Z`) et ne modifie pas `snap_A`.
  - `ticket_selections` conserve `odds_snapshot_id = snap_A` et la copie figée `locked_odds = 2.4000`.
  - Si `m_102` gagne, `tkt_202` est réglé sur `2.4000` (`payout = 240.00`), jamais sur `1.7500`.

### `TC-006` — Protection contre modification/suppression d'un `odds_snapshot` référencé *(Critique #3)*
- **Préconditions** : `snap_A` est référencé par au moins une `ticket_selection` ou un `backtest_bet`.
- **Entrées** : Tentative de suppression ou de mutation directe du `odds_snapshot` par le service d'ingestion ou un job de nettoyage.
- **Sorties attendues** :
  - Contrainte SQL `ON DELETE RESTRICT` + garde applicative `ImmutableSnapshotException`.
  - L'enregistrement `snap_A` reste intact (`odds = 2.4000`).

### `TC-007` — Rejet d'un pari pré-match sur un match déjà commencé (`live`) ou à l'instant exact du coup d'envoi *(Critique #4)*
- **Préconditions** :
  - Match `m_103` : `kickoff_at = 2026-06-15T18:00:00Z`.
  - Cas A : `now = 2026-06-15T18:00:00Z` (exactement à la seconde du coup d'envoi), statut encore `scheduled` (retard potentiel du feed).
  - Cas B : `now = 2026-06-15T18:05:00Z`, statut `live`.
- **Entrées** : `POST /api/v1/tickets` contenant `m_103` en mode pré-match.
- **Sorties attendues** :
  - Pour Cas A et Cas B : HTTP `422 Unprocessable Entity`, `error.code = "MATCH_ALREADY_STARTED"`.
  - Aucun débit sur la bankroll. Note : la règle horaire (`now >= kickoff_at`) prévaut même si le statut du match n'a pas encore basculé à `live`.

### `TC-008` — Rejet d'un pari sur un match terminé (`finished`), annulé (`cancelled`) ou reporté (`postponed`) *(Critique #4)*
- **Préconditions** : Matchs `m_fin` (`finished`), `m_can` (`cancelled`), `m_post` (`postponed`).
- **Entrées** : `POST /api/v1/tickets` (simple ou combiné incluant l'un de ces matchs).
- **Sorties attendues** :
  - HTTP `422 Unprocessable Entity`, `error.code = "MATCH_NOT_BETTABLE"`.
  - Rejet atomique du ticket combiné entier (aucune sélection partielle enregistrée).

---

## 3. Scénarios Critiques de Règlement (Settlement) & Calculs Combinés

### `TC-009` — Règlement exact d'un ticket simple gagnant *(Critique #5)*
- **Préconditions** :
  - Bankroll `bk_01` : `initial_balance = 1000.00`, `current_balance = 900.00` (après débit initial de `stake = 100.00` via transaction `tx_debit_1` de `-100.00`).
  - Ticket `tkt_win` : `status = validated`, `stake = 100.00`, `total_odds = 2.3500`, `potential_payout = 235.00`, sélection `HOME` sur `m_201`.
- **Entrées** : Match `m_201` passe au statut `finished` avec score officiel `2 - 1` (`HOME` gagnant). Exécution de `SettleMatchTicketsJob`.
- **Sorties attendues** :
  - `tkt_win.status = 'won'`, `tkt_win.payout = 235.00`, `tkt_win.net_profit = 135.00`, `tkt_win.settled_at` renseigné (UTC).
  - `bankrolls.current_balance = 1135.00` (`900.00 + 235.00`).
  - Nouvelle ligne dans `bankroll_transactions` : `type = 'ticket_win'`, `amount = +235.00`, `balance_before = 900.00`, `balance_after = 1135.00`, `reference_id = tkt_win.id`.
  - Cohérence ledger : `initial_balance + SUM(transactions.amount) = 1000.00 - 100.00 + 235.00 = 1135.00 == current_balance`.
  - Idempotence : relancer `SettleMatchTicketsJob` une seconde fois ne crédite pas à nouveau `235.00`.

### `TC-010` — Règlement exact d'un ticket simple perdant *(Critique #6)*
- **Préconditions** :
  - Bankroll `bk_01` : `current_balance = 925.50` (après mise initiale de `74.50` sur `tkt_loss`).
  - Ticket `tkt_loss` : `status = validated`, `stake = 74.50`, `total_odds = 3.1000`, sélection `AWAY` sur `m_202`.
- **Entrées** : Match `m_202` passe à `finished`, score `1 - 1` (`DRAW`). Exécution du règlement.
- **Sorties attendues** :
  - `tkt_loss.status = 'lost'`, `tkt_loss.payout = 0.00`, `tkt_loss.net_profit = -74.50`.
  - `bankrolls.current_balance` reste `925.50` (la mise ayant déjà été débitée à la validation).
  - Événement de règlement enregistré (transaction de type `ticket_loss` à `0.00` ou trace de règlement sans altérer le solde, selon la convention ledger retenue ; la somme du ledger reste strictement égale à `925.50`).

### `TC-011` — Remboursement d'un ticket simple annulé (`void`) *(Critique #7)*
- **Préconditions** :
  - Bankroll `bk_01` : `current_balance = 950.00` (mise `50.00` déjà débitée).
  - Ticket simple `tkt_void_single` : `stake = 50.00`, `total_odds = 1.9000`, match `m_203`.
- **Entrées** : Match `m_203` passe à `cancelled` (ou marché `Draw No Bet` terminé sur match nul). Exécution du règlement.
- **Sorties attendues** :
  - `tkt_void_single.status = 'void'`, `effective_odds = 1.0000`, `payout = 50.00`, `net_profit = 0.00`.
  - `bankrolls.current_balance = 1000.00` (`950.00 + 50.00`).
  - Transaction ledger `type = 'ticket_refund'`, `amount = +50.00`, `balance_before = 950.00`, `balance_after = 1000.00`.
  - La mise `50.00` est **exclue** de `effective_staked` dans le calcul du Yield (cf. `TC-025`).

### `TC-012` — Recalcul d'un ticket combiné contenant 1 sélection `void` et 2 sélections gagnantes *(Critique #7 & #8)*
- **Préconditions** :
  - Ticket combiné `tkt_combo_void` (`stake = 40.00`, initial `total_odds = 1.8000 × 2.1000 × 1.5000 = 5.6700`, initial `potential_payout = 226.80`) :
    - Jambe 1 (`m_301`) : cote `1.8000` -> résultat **`won`**
    - Jambe 2 (`m_302`) : cote `2.1000` -> résultat **`void`** (match annulé)
    - Jambe 3 (`m_303`) : cote `1.5000` -> résultat **`won`**
- **Entrées** : Les 3 matchs sont réglés.
- **Sorties attendues** :
  - La jambe 2 passe à `effective_odds = 1.0000` (`locked_odds = 2.1000` reste préservé pour audit).
  - Cote effective recalculée : `1.8000 × 1.0000 × 1.5000 = 2.7000`.
  - `payout = 40.00 × 2.7000 = 108.00`.
  - `net_profit = 108.00 - 40.00 = 68.00`.
  - `tkt_combo_void.status = 'won'`, bankroll créditée de `+108.00`.

### `TC-013` — Ticket combiné avec 1 sélection `void` et 1 sélection `lost` *(Critique #7)*
- **Préconditions** : Ticket combiné 2 jambes (`stake = 30.00`) : Jambe 1 `void` (`2.0000`), Jambe 2 `lost` (`1.6000`).
- **Sorties attendues** :
  - Le ticket entier est réglé **`lost`** (`payout = 0.00`, `net_profit = -30.00`).
  - Aucun remboursement partiel ; la jambe perdante annule le combiné.
  - Cas limite associé : si **toutes** les jambes d'un combiné sont `void`, le ticket entier passe `void`, `effective_odds = 1.0000`, remboursement `30.00`, `net_profit = 0.00`.

### `TC-014` — Précision `DECIMAL(10,4)` / `DECIMAL(15,2)` sur un combiné multi-jambes *(Critique #8)*
- **Préconditions** : Ticket combiné 4 sélections, `stake = 33.33`.
- **Table de vérification numérique exacte** :

| Jambe | Cote verrouillée (`DECIMAL(10,4)`) | Produit intermédiaire (précision 8) |
| :---: | :---: | :---: |
| 1 | `1.3700` | `1.37000000` |
| 2 | `1.8300` | `2.50710000` |
| 3 | `2.1900` | `5.49054900` |
| 4 | `1.4100` | `7.74167409` |

- **Calculs attendus** :
  - `total_odds` arrondi `HALF_UP` à 4 décimales : **`7.7417`** (et non `7.74167409` ni valeur flottante IEEE 754).
  - `potential_payout` = `ROUND_HALF_UP(33.33 × 7.7417, 2)` = `ROUND_HALF_UP(258.030861, 2)` = **`258.03`**.
  - `expected_net_profit` = `258.03 - 33.33` = **`224.70`**.
  - Assertion : aucun écart d'un centime entre le calcul backend PHP (`bcmath`), l'aperçu frontend TS (`decimal.js` / entier centimes) et le calcul local Flutter (`Decimal` package).

### `TC-015` — Interdiction de combiner deux sélections corrélées/incompatibles sur le même match *(Critique #8)*
- **Préconditions** : Match `m_401` (`scheduled`).
- **Entrées** : `POST /api/v1/tickets` avec 2 sélections du même match (`m_401 HOME` et `m_401 DRAW`, ou `m_401 HOME` et `m_401 OVER_2.5` si Bet Builder non activé).
- **Sorties attendues** :
  - HTTP `422 Unprocessable Entity`, `error.code = "DUPLICATE_MATCH_IN_ACCUMULATOR"`.

---

## 4. Scénarios Critiques RBAC, Abonnements & Quotas

### `TC-016` — Blocage serveur d'un utilisateur Free sur une fonctionnalité Pro/Premium *(Critique #9)*
- **Préconditions** : Utilisateur `user_free_01` (`role = 'user'`, `subscription.plan = 'free'`, `status = 'active'`).
- **Entrées** :
  1. `POST /api/v1/backtests` (création d'un backtest avancé réservé Pro/Premium, ou au-delà du quota Free).
  2. `POST /api/v1/backtests/{id}/walk-forward` (réservé Premium).
  3. `GET /api/v1/analytics/export?format=csv` (réservé Pro/Premium).
- **Sorties attendues** :
  - Pour chaque endpoint non autorisé par le plan `free` : HTTP **`403 Forbidden`**.
  - Corps JSON normé :
    ```json
    {
      "error": {
        "code": "PLAN_UPGRADE_REQUIRED",
        "message": "Cette fonctionnalité nécessite un abonnement Pro ou Premium.",
        "required_plan": "pro",
        "current_plan": "free"
      }
    }
    ```
  - Vérification qu'aucun job `RunBacktestJob` n'a été dispatché en file Redis.

### `TC-017` — Séparation stricte entre Rôle RBAC et Plan d'Abonnement *(Critique #9)*
- **Préconditions** :
  - Utilisateur `user_premium_01` (`role = 'user'`, `plan = 'premium'`).
  - Utilisateur `admin_01` (`role = 'admin'`, `plan = 'free'`).
- **Entrées & Sorties attendues** :
  - `user_premium_01` appelle `GET /api/v1/admin/users` -> HTTP **`403 Forbidden`** (`error.code = "FORBIDDEN_ROLE"`). Un abonnement payant ne donne jamais de droits d'administration.
  - `admin_01` appelle `GET /api/v1/admin/users` -> HTTP **`200 OK`**.

### `TC-018` — Expiration / Downgrade d'abonnement appliqué immédiatement côté serveur *(Critique #9)*
- **Préconditions** : Utilisateur `user_expired` dont l'abonnement `pro` a expiré à `T - 1 minute` (`ends_at < now()`, `status = 'expired'`).
- **Entrées** : Appel à une route nécessitant `feature:backtest_unlimited`.
- **Sorties attendues** :
  - HTTP `403 Forbidden` (`PLAN_UPGRADE_REQUIRED`).
  - Les données historiques existantes (anciens backtests et tickets) restent consultables en lecture seule (`GET`), mais aucune nouvelle ressource Pro ne peut être créée.

---

## 5. Scénarios Critiques de Synchronisation Mobile & Idempotence

### `TC-019` — Rejeu réseau d'une opération mobile synchronisée (zéro double débit) *(Critique #10)*
- **Préconditions** :
  - Bankroll `bk_mob` : `current_balance = 500.00`.
  - L'application mobile crée un ticket hors-ligne avec `client_uuid = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"` et `stake = 50.00`.
- **Entrées** :
  - Requête 1 : `POST /api/v1/sync/batch` avec en-tête `Idempotency-Key: sync-batch-001` et opération `{ client_uuid: "9b1deb4d-...", type: "create_ticket", payload: { bankroll_id: bk_mob, stake: "50.00", ... } }`.
  - Requête 2 (rejeu exact après perte de connexion simulée avant réception de la réponse) : même `Idempotency-Key` et même `client_uuid`.
  - Requête 3 (rejeu dans un nouveau batch avec un nouvel `Idempotency-Key: sync-batch-002` mais **même `client_uuid`**).
- **Sorties attendues** :
  - Requête 1 : HTTP `200 OK`, opération `status = "applied"`, `server_ticket_id = tkt_mob_01`, solde passe à **`450.00`**.
  - Requête 2 : HTTP `200 OK`, retourne le résultat idempotent (`status = "duplicate_ignored"`, `server_ticket_id = tkt_mob_01`), solde reste **`450.00`**.
  - Requête 3 : HTTP `200 OK`, détecte `client_uuid` déjà présent dans `tickets` / `sync_operations`, retourne `status = "duplicate_ignored"`, `server_ticket_id = tkt_mob_01`, solde reste **`450.00`**.
  - Base de données : exactement **1** ticket créé et **1** transaction ledger de `-50.00`.

### `TC-020` — Batch mobile mixte avec rejet partiel (match commencé pendant le mode offline) *(Critique #10 & #4)*
- **Préconditions** : Mobile hors-ligne crée 2 tickets :
  - Opération A (`uuid_A`, `stake = 20.00`) sur match `m_future` (toujours `scheduled`).
  - Opération B (`uuid_B`, `stake = 30.00`) sur match `m_started` (déjà démarré entre-temps à la reconnexion).
- **Entrées** : `POST /api/v1/sync/batch` contenant `[Opération A, Opération B]`.
- **Sorties attendues** :
  - HTTP `200 OK` avec rapport détaillé par opération :
    - `uuid_A` -> `status: "applied"`, ticket validé, solde débité de `20.00`.
    - `uuid_B` -> `status: "rejected"`, `error_code: "MATCH_ALREADY_STARTED"`, aucun débit de `30.00`.
  - Le mobile marque `uuid_A` synchronisé et `uuid_B` en erreur définitive sans boucle de retry infinie.

---

## 6. Scénarios Critiques de Backtesting Quantitatif & Anti-Biais

### `TC-021` — Étanchéité temporelle anti-look-ahead (exclusion des données futures) *(Critique #11)*
- **Préconditions** :
  - Fixture `AntiLeakageTrapFixture` contenant :
    - Match `m_past` (`kickoff_at = 2025-02-10T15:00:00Z`, terminé `2-0`).
    - Match `m_boundary` (`kickoff_at = 2025-03-01T20:00:00Z`, terminé `1-0`).
    - Match `m_future_leak` (`kickoff_at = 2025-03-02T15:00:00Z`, terminé `3-0`) — **en dehors** de la fenêtre `[2025-01-01, 2025-03-01]`.
  - Stratégie avec règle de forme récente (ex. « équipe avec >= 2 victoires sur les 3 derniers matchs **précédents** »).
- **Entrées** : Exécution de `BacktestEngine` sur `[2025-01-01T00:00:00Z, 2025-03-01T23:59:59Z]`.
- **Sorties attendues** :
  - `m_future_leak` n'est **jamais** parié ni inclus dans aucun calcul de statistique glissante.
  - Lors de l'évaluation du match `m_past` (`2025-02-10`), le contexte fourni au moteur de règles ne contient que les matchs terminés **strictement avant** `2025-02-10T15:00:00Z` (le résultat de `m_boundary` du `2025-03-01` est strictement invisible).
  - Un test d'injection de "canari futur" (modification du score de `m_boundary` après `2025-02-10`) prouve que la décision de pari sur `m_past` est strictement bit-à-bit identique.

### `TC-022` — Rejet strict des snapshots de cotes post-kickoff dans le backtest *(Critique #11)*
- **Préconditions** :
  - Match `m_trap` (`kickoff_at = 2025-02-15T17:00:00Z`, résultat `HOME` gagnant).
  - 3 snapshots de cotes pour `HOME` :
    - `snap_1` : `odds = 1.9500`, `captured_at = 2025-02-15T16:50:00Z` (**valide**, pré-match).
    - `snap_2` : `odds = 2.0500`, `captured_at = 2025-02-15T17:00:00Z` (**rejeté** : `>= kickoff_at`).
    - `snap_3` : `odds = 4.5000`, `captured_at = 2025-02-15T17:45:00Z` (**rejeté** : post-kickoff / live).
- **Entrées** : Exécution d'un backtest utilisant la dernière cote disponible pré-match (`closing_prematch`).
- **Sorties attendues** :
  - Le moteur sélectionne **exclusivement** `snap_1` (`1.9500`) car la contrainte SQL obligatoire impose `captured_at < match.kickoff_at`.
  - Si un match ne dispose d'aucun snapshot avec `captured_at < kickoff_at`, le match est ignoré (comptabilisé dans `skipped_missing_odds_count`) et jamais parié avec une cote post-kickoff.

### `TC-023` — Validation Walk-Forward étanche (In-Sample vs Out-of-Sample) *(Critique #11)*
- **Préconditions** : 2 saisons (`2023-2024` et `2024-2025`), configuration Walk-Forward : fenêtre In-Sample = 6 mois, Out-of-Sample = 3 mois, pas glissant = 3 mois.
- **Sorties attendues** :
  - Pour chaque pli (*fold*), `max(in_sample.kickoff_at) < min(out_of_sample.kickoff_at)` avec zéro chevauchement.
  - Les métriques agrégées Out-of-Sample sont calculées exclusivement sur les paris hors échantillon, sans ré-optimisation sur la fenêtre de test.

---

## 7. Scénarios Critiques de Métriques Financières (ROI, Yield, Max Drawdown)

### `TC-024` — Calcul exact du ROI et du Yield (hors paris `void`) *(Critique #12)*
- **Formules canoniques** :
  - `net_profit = SUM(payout) - SUM(staked)` (équivalent à `final_capital - initial_capital`)
  - `effective_staked = SUM(stake WHERE status IN ('won', 'lost'))` (les paris `void` sont exclus du dénominateur du Yield)
  - `yield (%) = (net_profit / effective_staked) * 100`
  - `roi (%) = (net_profit / initial_capital) * 100`
- **Jeu de données d'entrée** (`initial_capital = 1000.00`) :

| # | Statut | Mise (`stake`) | Cote (`odds`) | Gain (`payout`) | PnL (`net`) | Solde après |
| :-: | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | `won` | `100.00` | `2.1000` | `210.00` | `+110.00` | `1110.00` |
| 2 | `lost` | `50.00` | `1.9000` | `0.00` | `-50.00` | `1060.00` |
| 3 | `won` | `80.00` | `1.7500` | `140.00` | `+60.00` | `1120.00` |
| 4 | `lost` | `70.00` | `2.5000` | `0.00` | `-70.00` | `1050.00` |
| 5 | `void` | `200.00` | `1.8000` | `200.00` | `0.00` | `1050.00` |

- **Sorties exactes attendues** :
  - `total_staked_all` = `500.00`, mais **`effective_staked`** = `100.00 + 50.00 + 80.00 + 70.00` = **`300.00`**.
  - `net_profit` = `+110.00 - 50.00 + 60.00 - 70.00 + 0.00` = **`+50.00`**.
  - `final_capital` = **`1050.00`**.
  - **`yield`** = `(50.00 / 300.00) × 100` = **`16.6667 %`** (affiché `16.67 %` à 2 décimales, stocké `DECIMAL(10,4)` = `16.6667`).
  - **`roi`** = `(50.00 / 1000.00) × 100` = **`5.0000 %`** (`5.00 %`).
  - `win_rate` (sur paris décidés `won + lost = 4`) = `2 / 4 = 50.0000 %`.

### `TC-025` — Cas limites division par zéro (0 pari réglé ou 100 % `void`) *(Critique #12)*
- **Préconditions** : Backtest ou bankroll ayant `initial_capital = 1000.00` et 3 paris tous au statut `void` (`effective_staked = 0.00`).
- **Sorties attendues** :
  - Aucune exception `DivisionByZeroError`.
  - `yield = 0.0000` (ou `null` explicitement documenté dans le DTO avec libellé `N/A`), `roi = 0.0000`, `win_rate = 0.0000`, `net_profit = 0.00`.

### `TC-026` — Calcul exact du Max Drawdown (absolu et pourcentage) sur courbe séquentielle *(Critique #13)*
- **Formules canoniques** :
  - Pour chaque point `t` ordonné chronologiquement par `settled_at ASC, id ASC` :
    - `peak_t = MAX(peak_{t-1}, equity_t)` avec `peak_0 = initial_capital`
    - `dd_abs_t = peak_t - equity_t`
    - `dd_pct_t = (dd_abs_t / peak_t) * 100`
  - `max_drawdown_abs = MAX(dd_abs_t)` ; `max_drawdown_pct = MAX(dd_pct_t)`.
- **Courbe d'équité d'entrée** (`initial_capital = 1000.00`) :

| Étape `t` | Événement | Équité (`equity_t`) | Pic cumulé (`peak_t`) | DD Absolu (`dd_abs_t`) | DD % (`dd_pct_t`) |
| :---: | :--- | :---: | :---: | :---: | :---: |
| `0` | Départ | `1000.00` | `1000.00` | `0.00` | `0.0000 %` |
| `1` | Gain `+200.00` | `1200.00` | `1200.00` | `0.00` | `0.0000 %` |
| `2` | Perte `-150.00` | `1050.00` | `1200.00` | `150.00` | `12.5000 %` |
| `3` | Perte `-210.00` | `840.00` | `1200.00` | **`360.00`** | **`30.0000 %`** |
| `4` | Gain `+460.00` | `1300.00` | `1300.00` | `0.00` | `0.0000 %` |
| `5` | Perte `-390.00` | `910.00` | `1300.00` | **`390.00`** | **`30.0000 %`** |
| `6` | Gain `+190.00` | `1100.00` | `1300.00` | `200.00` | `15.3846 %` |

- **Sorties exactes attendues** :
  - **`max_drawdown_abs`** = **`390.00`** (atteint à l'étape `5` depuis le pic `1300.00`, et non `360.00`).
  - **`max_drawdown_pct`** = **`30.0000 %`** (atteint à l'étape `3` et égalé à l'étape `5`).
  - Vérification : si l'étape 5 était une perte de `-380.00` (`equity = 920.00`), alors `max_drawdown_abs = 380.00` (étape 5) tandis que `max_drawdown_pct = 30.0000 %` (étape 3 : `360/1200` > `380/1300 = 29.2308 %`), confirmant le calcul indépendant et rigoureux des deux indicateurs.

### `TC-027` — Drawdown nul sur courbe strictement croissante et ruine totale (`100 %`) *(Critique #13)*
- **Cas A** (équité : `1000.00 -> 1050.00 -> 1120.00`) : `max_drawdown_abs = 0.00`, `max_drawdown_pct = 0.0000 %`.
- **Cas B** (équité : `1000.00 -> 500.00 -> 0.00`) : `max_drawdown_abs = 1000.00`, `max_drawdown_pct = 100.0000 %`.

---

## 8. Scénarios Critiques de Concurrence & Intégrité Transactionnelle

### `TC-028` — 10 validations parallèles sur une bankroll ne permettant qu'un seul ticket *(Critique #14)*
- **Préconditions** :
  - Base **MySQL 8 réelle** (avec `DatabaseTruncation`, moteur `InnoDB`).
  - Bankroll `bk_conc` avec `current_balance = 100.00`.
  - Match `m_conc` (`scheduled`, cote `2.0000`).
- **Entrées** : Lancement simultané (via `Symfony Process` / pool concurrent de 10 workers PHP ou requêtes HTTP parallèles avec barrière de départ) de **10** requêtes `POST /api/v1/tickets` demandant chacune `stake = 80.00` sur `bk_conc`.
- **Sorties attendues** :
  - Grâce à `DB::transaction()` + `Bankroll::whereKey($id)->lockForUpdate()->first()` :
    - Exactement **1** requête retourne HTTP `201 Created`.
    - Exactement **9** requêtes retournent HTTP `422 Unprocessable Entity` (`INSUFFICIENT_VIRTUAL_BALANCE`).
  - `bankrolls.current_balance` est **exactement `20.00`** (jamais négatif, jamais `-700.00`).
  - Exactement **1** ticket créé et **1** transaction ledger de `-80.00`.

### `TC-029` — Concurrence entre règlement gagnant (`SettleMatchTicketsJob`) et nouveau pari utilisateur *(Critique #14)*
- **Préconditions** : Bankroll `bk_conc2` à `100.00` ; un ticket gagnant rapporte `+150.00` au même instant où l'utilisateur valide un nouveau ticket de `60.00`.
- **Entrées** : Exécution parallèle du worker de règlement et de l'API `POST /api/v1/tickets` sur `bk_conc2`.
- **Sorties attendues** :
  - Aucun *lost update* (écrasement de solde).
  - Solde final strictement égal à `100.00 + 150.00 - 60.00 = 190.00`.
  - La chaîne `balance_before` / `balance_after` des 2 transactions ledger est strictement continue (aucun saut).

---

## 9. Scénarios Métier Complémentaires (Gouvernance, Données & Cycle de Vie)

### `TC-030` — Blocage dur des seeders `synthetic_dev` en production (`RG-DATA-01`)
- **Préconditions** : `APP_ENV=production` simulé en contexte de test.
- **Entrées** : Exécution de `SyntheticDevelopmentSeeder::run()`.
- **Sorties attendues** : Levée immédiate de `RuntimeException` ; 0 ligne insérée en base.

### `TC-031` — Traçabilité `data_origin` sur les résultats de backtest
- **Préconditions** : Backtest lancé sur des matchs marqués `synthetic_dev`.
- **Entrées** : `GET /api/v1/backtests/{id}`.
- **Sorties attendues** : La réponse JSON inclut explicitement `"data_origin": "synthetic_dev"` et un drapeau `"contains_synthetic_data": true` afin que le Web et le Mobile affichent le bandeau d'avertissement correspondant.

### `TC-032` — Réinitialisation de bankroll virtuelle avec préservation de l'historique (ou reset audité)
- **Préconditions** : Bankroll `bk_reset` avec `initial_balance = 1000.00`, `current_balance = 240.00`, 1 ticket en attente (`validated`, `stake = 50.00`).
- **Entrées** : `POST /api/v1/bankrolls/bk_reset/reset`.
- **Sorties attendues** :
  - Si des tickets `validated` sont encore ouverts : HTTP `409 Conflict` (`PENDING_TICKETS_EXIST`) empêchant toute incohérence lors du futur règlement.
  - Si aucun ticket ouvert : solde ramené à `1000.00`, écriture d'une transaction ledger explicite `type = 'bankroll_reset'` (`amount = +760.00`, `balance_before = 240.00`, `balance_after = 1000.00`) préservant l'auditabilité intégrale du ledger.
