# Workflow — Simulation & Validation d'un Ticket Virtuel Pré-Match

> **Identifiant** : `WF-003` | **Domaine** : Sports/Odds, Bankroll & Simulation  
> **Objectif** : Permettre à un utilisateur de parcourir les matchs à venir, prévisualiser sa mise selon une méthode de staking, constituer un ticket virtuel (simple ou combiné) et le valider de manière idempotente et atomique avec verrouillage pessimiste du portefeuille (`SELECT ... FOR UPDATE`), vérification pré-match stricte, verrouillage d'un `odds_snapshot_id` immuable et écriture `stake_lock` au ledger.

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteurs** | Utilisateur authentifié (`user`, e-mail vérifié), API Laravel, Base de données relationnelle (ACID), Redis (idempotence) |
| **Préconditions** | Portefeuille virtuel actif appartenant à l'utilisateur ; solde disponible suffisant (`available_balance >= stake`) ; tous les matchs sélectionnés ont `status = scheduled` et `kickoff_at > NOW() UTC` ; en-tête `Idempotency-Key` obligatoire sur `/validate`. |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    actor User as Utilisateur (Web / Flutter)
    participant API as API Laravel (/api/v1)
    participant DB as Base de donnees (ACID)

    User->>API: GET /api/v1/matches?filter[status]=scheduled
    API-->>User: 200 OK (matchs pre-match + data_origin)
    User->>API: GET /api/v1/matches/{id}/odds
    API-->>User: 200 OK (marches + odds_snapshot_id + cotes DECIMAL(10,4))

    opt Calcul de mise (Staking)
        User->>API: POST /api/v1/staking/preview (portfolio_id, method, odds, probability)
        API-->>User: 200 OK (recommended_stake en DECIMAL(15,2))
    end

    User->>API: POST /api/v1/tickets (portfolio_id, stake, selections[])
    API->>DB: INSERT virtual_tickets (status="draft") + draft selections
    API-->>User: 201 Created { data: { ticket_id, status: "draft" } }

    Note over User,DB: Validation definitive idempotente et atomique
    User->>API: POST /api/v1/tickets/{id}/validate [Idempotency-Key]
    API->>API: Verification Idempotency-Key + Policy Ownership + Email verifie
    API->>DB: BEGIN TRANSACTION
    API->>DB: SELECT * FROM portfolios WHERE id=? FOR UPDATE
    API->>DB: Verification status ticket = "draft", pas de doublon de match
    API->>DB: Verification chaque match: kickoff_at > NOW() UTC et marche non suspendu
    API->>DB: Chargement dernier odds_snapshot_id officiel pour chaque selection
    API->>API: Comparaison cote calculee (BCMath) vs client_expected_total_odds
    API->>API: Verification available_balance >= stake et stop-loss portefeuille
    API->>DB: INSERT virtual_bets (odds_snapshot_id, locked_odds DECIMAL(10,4), status="pending")
    API->>DB: UPDATE virtual_tickets SET status="open", total_odds, potential_payout, validated_at=NOW()
    API->>DB: UPDATE portfolios SET locked_balance = locked_balance + stake, available_balance = available_balance - stake
    API->>DB: INSERT portfolio_transactions (type="stake_lock", amount=-stake, balance_after)
    API->>DB: COMMIT TRANSACTION
    API-->>User: 200 OK { data: { ticket, bets, updated_balances } }
```

---

## 3. Déroulement étape par étape

1. **Navigation et sélection des marchés** : L'utilisateur consulte les matchs à venir (`GET /api/v1/matches`) et leurs derniers snapshots de cotes (`GET /api/v1/matches/{id}/odds`). Chaque sélection référence un `odds_snapshot_id` horodaté et tagué `data_origin`.
2. **Aide au staking (optionnel)** : L'appel `POST /api/v1/staking/preview` calcule en arithmétique exacte (BCMath) la mise recommandée (Flat, % Bankroll, Kelly, Fractional Kelly, Fibonacci) en respectant les plafonds de risque configurés sur le portefeuille.
3. **Création du brouillon (`draft`)** : `POST /api/v1/tickets` crée le ticket en statut `draft` (modifiable via `PATCH` ou supprimable via `DELETE` tant qu'il n'est pas validé).
4. **Validation idempotente (`POST /api/v1/tickets/{id}/validate`)** :
   - Contrôle de l'en-tête `Idempotency-Key` (UUID v4) pour prévenir tout double verrouillage en cas de double clic ou de latence réseau.
   - Ouverture d'une transaction SQL ACID.
   - **Verrouillage pessimiste** `SELECT ... FOR UPDATE` sur la ligne `portfolios` afin de sérialiser les validations concurrentes d'un même portefeuille.
   - **Contrôle pré-match absolu** : Pour chaque sélection, `match.kickoff_at > NOW() UTC` et `match.status === 'scheduled'`. Si un seul match a commencé -> rollback et `409 TICKET_MATCH_ALREADY_STARTED`.
   - **Anti-corrélation combiné** : Un ticket `accumulator` ne peut pas contenir deux sélections portant sur le même `match_id` (`422 TICKET_DUPLICATE_MATCH_IN_ACCUMULATOR`).
   - **Verrouillage des cotes** : Le backend récupère le dernier `odds_snapshot_id` actif côté serveur (il ne fait jamais confiance à une cote numérique transmise par le client). Si la cote totale (produit exact BCMath des cotes unitaires arrondi à 4 décimales) diffère de `client_expected_total_odds` et que `accept_odds_movement === false` -> rollback et `409 ODDS_CHANGED` avec les nouvelles cotes.
   - **Contrôle de solvabilité virtuelle et stop-loss** : Vérification `available_balance >= stake` (`422 INSUFFICIENT_BALANCE`) et vérification de la limite de perte journalière/hebdomadaire virtuelle configurée (`422 BANKROLL_STOP_LOSS_TRIGGERED`).
   - **Persistance atomique** : Création des lignes immuables `virtual_bets` (liées à `odds_snapshot_id`), passage du ticket à `open`, mise à jour de `locked_balance` / `available_balance` et écriture de la transaction `stake_lock` dans `portfolio_transactions`.
5. **Annulation pré-match (optionnel)** : Tant que le premier match du ticket n'a pas débuté (et selon la fenêtre de tolérance configurée), `POST /api/v1/tickets/{id}/cancel` libère la mise (`stake_release` + `virtual_refund`) et passe le ticket à `cancelled`.

---

## 4. Cas d'erreur et branches alternatives

| Cas limite | Code HTTP / Erreur | Comportement |
| :--- | :--- | :--- |
| Deux requêtes de validation simultanées dépassant le solde | 1ère `200 OK`, 2ème `422 INSUFFICIENT_BALANCE` | Sérialisées proprement par `SELECT ... FOR UPDATE` sur `portfolios` |
| Variation de cote entre l'ajout au panier et le clic Valider | `409 ODDS_CHANGED` | Renvoie les nouvelles cotes ; le client propose d'accepter ou d'ajuster |
| Match démarré 2 secondes avant la validation | `409 TICKET_MATCH_ALREADY_STARTED` | Rejet strict (anti-triche / intégrité simulation pré-match) |
| Requête rejouée avec même `Idempotency-Key` | `200 OK` (`X-Idempotency-Replayed: true`) | Aucun second débit ; renvoie exactement le ticket déjà validé |
| Marché suspendu par le fournisseur | `409 ODDS_MARKET_SUSPENDED` | Rollback transactionnel |

---

## 5. Invariants

- Un ticket `open` est **immuable** sur ses sélections, sa mise (`DECIMAL(15,2)`) et ses `odds_snapshot_id` (`DECIMAL(10,4)`).
- Le portefeuille respecte toujours `current_balance = available_balance + locked_balance` et `available_balance >= 0.00`.
