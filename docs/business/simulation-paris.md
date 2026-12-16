# Simulation de Paris Virtuels — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : `Simulation`  
> **Règles liées** : `RG-023` à `RG-035`, `RG-057` à `RG-059`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Périmètre du module de simulation

Le module de simulation permet aux utilisateurs de placer des **tickets virtuels pré-match** (simples ou combinés) adossés à leurs portefeuilles virtuels, en utilisant les cotes réelles fournies par les connecteurs (`OddsProviderInterface`) et en appliquant un règlement automatisé strict dès réception des résultats officiels.

- **Types de tickets supportés** : `single` (1 sélection) et `combined` (2 à $N$ sélections, par défaut $N_{\max} = 20$ configurable).
- **Mode temporel V1** : **Pré-match strict uniquement**. Aucun pari *live / in-play* n'est accepté en V1.
- **Unicité par match en combiné (`RG-026`)** : En V1, un ticket `combined` ne peut pas contenir deux sélections portant sur le même match (protection contre les sélections corrélées ou contradictoires comme « Équipe A gagne » + « Plus de 2.5 buts » dans un même combiné).

---

## 2. Machine à états complète des tickets et sélections

### 2.1 Statuts officiels d'un ticket (`tickets.status`)

Les 9 statuts canoniques sont : `draft`, `pending_sync`, `validated`, `pending`, `won`, `lost`, `refunded`, `cancelled`, `expired`.

```mermaid
stateDiagram-v2
    [*] --> draft : "Création brouillon (Web / Mobile)"
    [*] --> pending_sync : "Soumission hors ligne (Mobile Offline)"
    draft --> pending_sync : "Mise en file outbox (hors ligne)"
    draft --> validated : "Validation serveur pré-match OK"
    draft --> cancelled : "Suppression / abandon brouillon"
    draft --> expired : "Coup d'envoi dépassé avant validation"

    pending_sync --> validated : "Sync push OK (server_received_at < kickoff_at)"
    pending_sync --> expired : "Rejet sync (match déjà démarré)"
    pending_sync --> cancelled : "Rejet conflit cote / annulation client"

    validated --> pending : "Verrouillage mise (stake_lock) & snapshot figé"

    pending --> cancelled : "Annulation utilisateur avant cutoff pré-match"
    pending --> won : "Règlement : toutes sélections won (ou won+void)"
    pending --> lost : "Règlement : au moins 1 sélection lost"
    pending --> refunded : "Règlement : toutes sélections void"

    won --> lost : "Re-règlement admin audité (correction score officiel)"
    won --> refunded : "Re-règlement admin audité (match annulé)"
    lost --> won : "Re-règlement admin audité (correction score officiel)"
    lost --> refunded : "Re-règlement admin audité (match annulé)"
    refunded --> won : "Re-règlement admin audité (rétablissement résultat)"
    refunded --> lost : "Re-règlement admin audité (rétablissement résultat)"
```

> **Note d'implémentation sur `validated` → `pending`** : Dans la transaction SQL de validation, le ticket transite par `validated` (horodatage `validated_at`, snapshot de cote figé, écriture `stake_lock`) puis passe immédiatement à `pending` (en attente de résultat sportif). L'état `validated` reste tracé dans l'historique d'événements pour distinguer formellement la validation contractuelle de l'attente de règlement.

### 2.2 Statuts officiels d'une sélection (`ticket_selections.status`)

Les 5 statuts canoniques d'une ligne de sélection sont : `pending`, `won`, `lost`, `void`, `cancelled`.

| Statut sélection | Signification | Cote effective de règlement |
| :--- | :--- | :---: |
| `pending` | Match non terminé ou résultat officiel non encore confirmé | `locked_odds` (provisoire) |
| `won` | Condition du marché satisfaite selon `MarketRuleInterface` | `locked_odds` |
| `lost` | Condition du marché non satisfaite | `0.0000` (ticket entier `lost`) |
| `void` | Match annulé, abandonné ou reporté hors fenêtre réglementaire | `1.0000` |
| `cancelled` | Ticket annulé avant coup d'envoi | N/A |

---

## 3. Règles de validation pré-match, snapshot et idempotence

### 3.1 Cutoff pré-match souverain (`RG-023`)

À réception de la requête de validation (Web ou `sync/push` Mobile), le serveur capture son propre horodatage UTC `server_received_at = now('UTC')` et contrôle pour chaque sélection $k$ :

$$\text{server\_received\_at} < (\text{match}_k.\text{kickoff\_at} - \Delta_{\text{cutoff}})$$

- $\Delta_{\text{cutoff}}$ est une marge de sécurité configurable en secondes (défaut : `0` seconde ou `30` secondes selon politique opérateur).
- Si une seule sélection échoue à ce contrôle, le ticket entier est rejeté (statut `expired` s'il provenait d'un `draft` ou `pending_sync`, ou réponse `422 MATCH_ALREADY_STARTED`).

### 3.2 Verrouillage immuable des cotes (`odds_snapshot_id`)

Au moment de la validation (`RG-024`) :
1. Le serveur résout le dernier snapshot valide de la sélection vérifiant `captured_at < match.kickoff_at` et `data_origin != 'unavailable'`.
2. Il stocke dans `ticket_selections` :
   - `odds_snapshot_id` (clé étrangère immuable vers `odds_snapshots`)
   - `locked_odds` (`DECIMAL(10,4)`)
   - `market_code`, `selection_code`, `line_value` (ex. `2.5` pour `OVER_GOALS`)
3. Si le client avait transmis une cote attendue (`expected_odds`) et que la cote serveur a évolué entre l'affichage et la soumission, le serveur applique la politique de tolérance choisie par l'utilisateur (`accept_any`, `accept_higher_only`, `reject_on_change`, `accept_within_pct`).

### 3.3 Idempotence de validation (`RG-025`)

- Le client génère une `idempotency_key` (UUID v4) avant d'envoyer `POST /api/v1/tickets`.
- La table `tickets` porte une contrainte unique `(user_id, idempotency_key)`.
- En cas de double clic ou de *retry* réseau, le backend intercepte la clé existante et retourne le ticket déjà créé (`200 OK` avec en-tête `X-Idempotency-Replayed: true`) sans effectuer de second débit `stake_lock`.

---

## 4. Règles de règlement (Simples & Combinés)

### 4.1 Ticket simple (`type = 'single'`)

Soit $S$ la mise (`DECIMAL(15,2)`) et $o$ la cote figée (`DECIMAL(10,4)`) :

| Issue de la sélection | Statut ticket | Payout virtuel brut | Profit net | Écriture ledger |
| :--- | :---: | :---: | :---: | :--- |
| `won` | `won` | $\text{round}_2(S \times o)$ | $P - S$ | `virtual_win` (`+P`, `locked -S`) |
| `lost` | `lost` | `0.00` | $-S$ | `virtual_loss` (`0.00`, `locked -S`) |
| `void` | `refunded` | $S$ | `0.00` | `virtual_refund` (`+S`, `locked -S`) |

### 4.2 Ticket combiné (`type = 'combined'`)

Soit un ticket combiné de $n \ge 2$ sélections avec cotes figées $o_1, \dots, o_n$ et mise $S$ :

1. **Règle de perte immédiate (`RG-030`)** : Si $\exists k \in \{1..n\}$ tel que $\text{status}_k = \text{lost}$, le ticket passe immédiatement au statut **`lost`**, payout = `0.00`, écriture `virtual_loss`. Il n'est pas nécessaire d'attendre la fin des autres matchs pour constater la perte (les autres sélections restent néanmoins mises à jour à titre statistique dès la fin de leurs matchs).
2. **Règle d'attente** : Si aucune sélection n'est `lost` et qu'au moins une sélection est encore `pending`, le ticket reste **`pending`**.
3. **Règle de remboursement intégral (`RG-029`)** : Si toutes les sélections sont réglées et que $\forall k, \text{status}_k = \text{void}$, le ticket passe au statut **`refunded`**, payout = $S$, écriture `virtual_refund`.
4. **Règle de gain avec gestion des `void` (`RG-028`, `RG-031`)** : Si toutes les sélections sont réglées, aucune n'est `lost`, et au moins une est `won` :
   - Chaque sélection `void` prend la cote effective $o'_k = 1.0000$.
   - Chaque sélection `won` conserve sa cote figée $o'_k = o_k$.
   - La cote combinée effective vaut :
     $$O_{\text{eff}} = \text{round}_4\left(\prod_{k=1}^{n} o'_k\right)$$
   - Le payout virtuel brut vaut :
     $$P = \text{round}_2(S \times O_{\text{eff}})$$
   - Le ticket passe **`won`**, écriture `virtual_win` (`+P`, `locked -S`).

#### Exemple chiffré d'un combiné avec jambe `void`
- Mise $S = 20.00\text{ EUR}$ sur 3 matchs :
  - Match 1 (`1X2` Domicile) : $o_1 = 1.8500$ → **`won`**
  - Match 2 (`OVER_GOALS 2.5`) : $o_2 = 2.1000$ → **`void`** (match reporté > 48h) → $o'_2 = 1.0000$
  - Match 3 (`BTTS yes`) : $o_3 = 1.7500$ → **`won`**
- Cote initiale annoncée : $1.8500 \times 2.1000 \times 1.7500 = 6.7988$ (gain potentiel initial : `135.98 EUR`).
- Cote effective de règlement : $1.8500 \times 1.0000 \times 1.7500 = 3.2375$.
- Payout virtuel crédité (`virtual_win`) : $\text{round}_2(20.00 \times 3.2375) = \mathbf{64.75\text{ EUR}}$ (profit net : `+44.75 EUR`).

---

## 5. Règlement automatique et re-règlement administratif audité

### 5.1 Déclenchement automatique
1. Lorsque `ResultsProviderInterface` ingère un match passant à `finished` (avec score final validé) ou `cancelled`/`postponed_void` :
2. Un événement `MatchResultConfirmed` est émis et traité de façon asynchrone par le `TicketSettlementService`.
3. Le service verrouille le portefeuille (`SELECT ... FOR UPDATE`), évalue les sélections concernées via `MarketRuleInterface`, met à jour le ticket, crée une entrée dans `ticket_settlements` (`version = 1`, `trigger = 'automatic'`) et écrit la transaction ledger.
4. Une notification `TicketSettledNotification` est envoyée à l'utilisateur.

### 5.2 Re-règlement exceptionnel par un Administrateur (`UC-025`, `RG-034`)
Si une instance sportive corrige ultérieurement un résultat officiel (ou si un flux fournisseur avait publié un score erroné) :
1. Un `Admin` ou `Super Admin` déclenche le re-règlement avec un **motif obligatoire**.
2. Au sein d'une transaction SQL unique avec verrou pessimiste sur le portefeuille :
   - Le système calcule la différence exacte $\Delta = P_{\text{nouveau}} - P_{\text{ancien}}$.
   - Aucune écriture ledger existante n'est modifiée ni supprimée : une nouvelle écriture **`admin_adjustment`** de montant $\Delta$ est ajoutée à `portfolio_transactions`.
   - Une nouvelle ligne est insérée dans `ticket_settlements` (`version = n + 1`, `trigger = 'admin_resettlement'`, `actor_id`, `reason`, `previous_status`, `new_status`, `delta_amount`).
   - Une entrée complète est écrite dans `audit_logs`.
   - L'utilisateur reçoit une notification expliquant l'ajustement.
3. **Cas limite du solde insuffisant lors d'un re-règlement défavorable** : Si un ticket initialement `won` est corrigé en `lost` alors que l'utilisateur a déjà remisé tout son solde virtuel, l'écriture `admin_adjustment` est tout de même enregistrée pour l'exactitude comptable (cas unique autorisant temporairement un `available_balance` négatif bloquant tout nouveau ticket jusqu'à apurement ou nouvelle résolution).
