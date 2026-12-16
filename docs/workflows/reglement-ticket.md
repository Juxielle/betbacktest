# Workflow — Règlement Automatisé & Re-règlement Audité des Tickets Virtuels

> **Identifiant** : `WF-004` | **Domaine** : Results, Simulation, Bankroll & Admin  
> **Objectif** : Régler automatiquement et de manière déterministe tous les paris (`virtual_bets`) et tickets (`virtual_tickets`) dès réception d'un résultat officiel final, évaluer exactement les **9 marchés canoniques** (y compris `void` / `half_won` / `half_lost` en combiné), comptabiliser les mouvements de ledger, auditer chaque règlement dans `ticket_settlements`, notifier l'utilisateur et encadrer le re-règlement administrateur en cas de correction officielle de score.

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteurs** | Connecteur `ResultsProviderInterface`, Worker Redis (`SettleMatchTicketsJob`), Administrateur (`admin` / `super_admin` pour re-règlement), Utilisateur (notifié) |
| **Préconditions** | Match passé au statut officiel `finished` (ou `cancelled` / `postponed` au-delà du délai réglementaire) avec score mi-temps (`ht_home`, `ht_away`) et temps réglementaire (`ft_home`, `ft_away`) validés ; tickets cibles en statut `open`. |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    participant Prov as ResultsProvider / Admin
    participant Queue as Redis Queue (SettleMatchTicketsJob)
    participant Engine as MarketRuleEvaluator (9 marches)
    participant DB as Base de donnees (ACID)
    participant Notif as Service Notifications (Push / In-App)

    Prov->>DB: Persistence resultat officiel (match_results: ft_home, ft_away, ht_home, ht_away, status=finished)
    Prov->>Queue: Dispatch SettleMatchTicketsJob(match_id)

    Queue->>DB: Chargement de tous les virtual_bets status="pending" pour match_id
    loop Pour chaque virtual_bet impacte
        Queue->>Engine: evaluate(market_code, selection_code, line, match_result)
        Engine-->>Queue: outcome ("won" | "lost" | "void" | "half_won" | "half_lost") + effective_odds
        Queue->>DB: UPDATE virtual_bets SET status=outcome, settled_at=NOW()
    end

    Note over Queue,DB: Agregation par virtual_ticket concerne
    loop Pour chaque virtual_ticket affecte
        Queue->>DB: BEGIN TRANSACTION
        Queue->>DB: SELECT * FROM virtual_tickets WHERE id=? FOR UPDATE
        Queue->>DB: Verification si tous les virtual_bets du ticket sont regles (ou si 1 bet = "lost")
        alt Ticket reglable (complet ou deja perdu)
            Queue->>DB: SELECT * FROM portfolios WHERE id=? FOR UPDATE
            Queue->>Engine: Calcul exact BCMath payout_final, net_profit (incluant recalcul void/half en combine)
            Queue->>DB: UPDATE virtual_tickets SET status, settled_odds, payout, profit_loss, settled_at
            Queue->>DB: INSERT portfolio_transactions (type="stake_release", amount=+stake)
            Queue->>DB: INSERT portfolio_transactions (type="virtual_win" | "virtual_loss" | "virtual_refund")
            Queue->>DB: UPDATE portfolios SET current_balance, locked_balance, available_balance
            Queue->>DB: INSERT ticket_settlements (version=1, trigger="auto_result", snapshot_result, settled_by=NULL)
            Queue->>DB: COMMIT TRANSACTION
            Queue->>Notif: Dispatch Notification (in-app + push FCM/APNs)
        else D'autres matchs du combine restent "pending"
            Queue->>DB: COMMIT (ticket reste "open")
        end
    end
```

---

## 3. Règles d'évaluation des 9 marchés Football initiaux (Temps réglementaire 90 min + arrêts de jeu)

| # | Code Marché | Sélections | Règle d'évaluation exacte (`MarketRuleInterface`) |
| :-: | :--- | :--- | :--- |
| 1 | `1X2` | `home` (`1`), `draw` (`X`), `away` (`2`) | `home` si `ft_home > ft_away`, `draw` si `ft_home == ft_away`, `away` si `ft_home < ft_away` |
| 2 | `DOUBLE_CHANCE` | `1X`, `12`, `X2` | `1X` si `ft_home >= ft_away`, `12` si `ft_home != ft_away`, `X2` si `ft_home <= ft_away` |
| 3 | `OVER_GOALS` | `over_{line}` (ex. `0.5`, `1.5`, `2.5`, `3.5`) | `total = ft_home + ft_away`. `won` si `total > line`, `lost` si `total < line`, `void` si `total == line` (ligne entière) |
| 4 | `UNDER_GOALS` | `under_{line}` (ex. `0.5`, `1.5`, `2.5`, `3.5`) | `total = ft_home + ft_away`. `won` si `total < line`, `lost` si `total > line`, `void` si `total == line` (ligne entière) |
| 5 | `BTTS` | `yes`, `no` | `yes` si `ft_home > 0 && ft_away > 0`, sinon `no` |
| 6 | `EXACT_SCORE` | `"{h}-{a}"` (ex. `"2-1"`), `other` | `won` si `ft_home == h && ft_away == a`, sinon `lost` |
| 7 | `TOTAL_GOALS_RANGE` | `0-1`, `2-3`, `4+` (ou exact `0`, `1`, `2`, `3`, `4+`) | `total = ft_home + ft_away` comparé à la borne configurée sur `market_selections` |
| 8 | `HALFTIME_RESULT` | `home` (`1`), `draw` (`X`), `away` (`2`) | Comparaison du score mi-temps (`ht_home` vs `ht_away`) |
| 9 | `HT_FT` | `1/1`, `1/X`, `1/2`, `X/1`, `X/X`, `X/2`, `2/1`, `2/X`, `2/2` | Comparaison conjointe de l'issue mi-temps (`ht_home` vs `ht_away`) et fin de match (`ft_home` vs `ft_away`) |

> **Extensibilité** : Tout futur marché additionnel (ex. `DNB`, `ASIAN_HANDICAP`, `EUROPEAN_HANDICAP` ou marchés Basketball/Tennis) s'enregistre via un nouvel adaptateur `MarketRuleInterface` sans modifier le moteur de règlement ni le moteur de backtesting.

---

## 4. Règlement des tickets simples, combinés et cas `void` / `refunded`

Tous les calculs sont exécutés en **BCMath** (`DECIMAL(10,4)` pour les cotes effectives, `DECIMAL(15,2)` pour les paiements) :

- **Ticket simple (`single`)** :
  - `won` : `payout = round(stake * locked_odds, 2)`, profit net `payout - stake`.
  - `lost` : `payout = "0.00"`, profit net `-stake`.
  - `void` (match annulé/reporté > 48h, ligne entière exacte) : `payout = stake`, statut ticket `refunded`, mouvement `virtual_refund`.
- **Ticket combiné (`combined`)** :
  - Si **au moins une sélection est `lost`** : le ticket est réglé en `lost` (`payout = "0.00"`) dès que la perte est définitive.
  - Si **une ou plusieurs sélections sont `void`** : leur cote effective passe à `"1.0000"` ; la cote totale recalculée (`settled_odds`) est le produit des cotes effectives restantes. Si toutes les sélections sont `void`, le ticket passe en `refunded` et la mise est intégralement restituée (`virtual_refund`).
  - Écriture comptable au ledger (`portfolio_transactions`) :
    1. `stake_release` (`+stake` transféré de `locked_balance` vers disponible en cours de règlement) ;
    2. Selon l'issue : `virtual_win` (`+net_profit` ou crédit total selon convention comptable choisie, invariant strict : `delta_current_balance = payout - stake`), `virtual_loss` (`-stake` enregistré comme perte réalisée) ou `virtual_refund` (`0.00` net sur `current_balance`, restitution intégrale de `available_balance`).

---

## 5. Workflow de Re-règlement Audité par Administrateur

En cas d'erreur officielle du fournisseur de résultats ou de décision disciplinaire sur tapis vert :

1. Un `admin` ou `super_admin` appelle `POST /api/v1/admin/tickets/{id}/resettle` (ou déclenche un re-règlement par `match_id`) en fournissant obligatoirement un `reason` détaillé (≥ 10 caractères) et le résultat corrigé vérifié.
2. **Jamais d'effacement de l'historique** : Le système calcule l'écart exact `adjustment = new_payout - previous_payout` (`DECIMAL(15,2)`).
3. Dans une transaction ACID avec `SELECT ... FOR UPDATE` sur le portefeuille :
   - Insertion d'une écriture compensatoire explicite `settlement_adjustment` dans `portfolio_transactions` (le solde peut exceptionnellement passer négatif si la bankroll a été réengagée ; une alerte utilisateur est alors affichée).
   - Création d'une nouvelle ligne versionnée dans `ticket_settlements` (`version = n + 1`, `trigger = "admin_resettlement"`, `settled_by = admin_id`, `reason`).
   - Enregistrement complet (`before_state` / `after_state`) dans `audit_logs`.
   - Notification transparente envoyée à l'utilisateur expliquant la correction officielle.

---

## 6. Invariants et résilience

- **Idempotence du job** : Si `SettleMatchTicketsJob` est exécuté deux fois pour le même `match_id`, le verrou `FOR UPDATE` et le contrôle `status === 'open'` empêchent tout double crédit virtuel.
- **Intégrité ledger** : Après chaque règlement ou re-règlement, `SUM(portfolio_transactions)` reste strictement égal à `portfolios.current_balance`.
