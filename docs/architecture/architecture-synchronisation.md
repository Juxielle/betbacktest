# Architecture de Synchronisation — Protocole Flutter ↔ Laravel

> **Endpoints principaux** : `POST /api/v1/sync` (Push par lot) · `GET /api/v1/sync/pull?cursor=...` (Pull incrémental par delta)  
> **Domaine Backend** : `Synchronization` (`sync_devices`, `sync_operations`, `sync_logs`)

---

## 1. Vue d'Ensemble du Protocole

La synchronisation entre l'application mobile Flutter et le backend Laravel suit un protocole **Push-then-Pull**, **idempotent**, **orienté curseur** et **strictement autoritaire côté serveur** :

1. **Enregistrement d'appareil** : À la connexion mobile, l'appareil est enregistré dans `user_devices` et `sync_devices` avec son `device_uuid`.
2. **Phase 1 — Push (`POST /api/v1/sync`)** : Le client envoie un lot ordonné (FIFO, max 50 opérations par requête) des mutations en attente dans `local_sync_queue`. Chaque opération porte un `client_uuid` (UUID v4) et une `idempotency_key` (UUID v4).
3. **Phase 2 — Pull (`GET /api/v1/sync/pull?cursor=...`)** : Une fois le push acquitté, le client récupère tous les deltas serveur modifiés depuis son dernier `cursor` opaque (matchs, cotes, portefeuilles, tickets réglés, stratégies, rapports de backtests, notifications de conflit).
4. **Transaction locale Drift** : Les résultats du Push et du Pull sont appliqués atomiquement dans SQLite (Drift), mettant à jour les statuts des entités locales et le nouveau `last_cursor` dans `sync_metadata`.

---

## 2. Diagramme de Séquence Complet

```mermaid
sequenceDiagram
    autonumber
    participant App as Flutter Mobile App
    participant Drift as Drift SQLite (Local)
    participant API as Laravel API (/api/v1/sync)
    participant DB as MySQL 8 (Authoritative)

    Note over App,Drift: Utilisateur hors ligne : cree un ticket virtuel
    App->>Drift: INSERT cached_tickets (PENDING_SYNC, client_uuid)
    App->>Drift: INSERT local_sync_queue (idempotency_key, payload)

    Note over App,API: Retour de la connectivite reseau (Foreground ou Workmanager)
    App->>Drift: SELECT operations PENDING/FAILED_RETRYABLE (LIMIT 50)
    Drift-->>App: Batch de N operations + last_cursor
    App->>Drift: UPDATE local_sync_queue SET status = IN_FLIGHT

    App->>API: POST /api/v1/sync (device_uuid, operations[])
    API->>DB: Verifie sync_devices + idempotency_key par operation
    loop Pour chaque operation du lot (ordre FIFO)
        alt Operation deja traitee (idempotency_key existante)
            DB-->>API: Retourne resultat precedent exact (Idempotence)
        else Nouvelle operation (ex. CREATE ticket)
            API->>DB: Verifie server_received_at < match.kickoff_at & solde FOR UPDATE
            alt Valide
                DB-->>API: Ticket OPEN + debit portfolio_transactions + sync_operations = APPLIED
            else Kickoff depasse ou solde insuffisant
                DB-->>API: Ticket REJECTED (KICKOFF_PASSED_BEFORE_SYNC) + sync_operations = REJECTED
            end
        end
    end
    API-->>App: 200 OK (server_time_utc, results[] par operation)

    App->>Drift: Applique resultats (ACKED / REJECTED_PERMANENT / CONFLICT)
    opt Au moins une operation REJECTED ou CONFLICT
        App->>App: Affiche notification explicite a l'utilisateur
    end

    App->>API: GET /api/v1/sync/pull?cursor=CUR_001&device_uuid=...
    API->>DB: Requete deltas (updated_at > cursor) scopes au user_id
    DB-->>API: Deltas + next_cursor + has_more
    API-->>App: 200 OK (changes, next_cursor, has_more, server_time_utc)

    App->>Drift: Transaction atomique (upsert deltas + update sync_metadata.last_cursor)
    opt has_more == true
        App->>API: Boucle GET /api/v1/sync/pull?cursor=next_cursor
    end
```

---

## 3. Machine à États de `sync_operations` (Côté Serveur)

```mermaid
stateDiagram-v2
    [*] --> RECEIVED : Reception lot POST /api/v1/sync
    RECEIVED --> PROCESSING : Verrou idempotency_key acquis
    PROCESSING --> APPLIED : Mutation acceptee et persistee
    PROCESSING --> REJECTED : Regle metier violee (ex. KICKOFF_PASSED_BEFORE_SYNC)
    PROCESSING --> CONFLICT : Conflit de version detecte (ex. strategie modifiee sur Web)
    PROCESSING --> FAILED_TEMP : Erreur technique transitoire (ex. deadlock / timeout)
    FAILED_TEMP --> PROCESSING : Rejeu du client avec meme idempotency_key
    APPLIED --> [*]
    REJECTED --> [*]
    CONFLICT --> [*]
```

| Statut Serveur (`sync_operations.status`) | Signification | Action Requise côté Client Flutter |
|---|---|---|
| `RECEIVED` | Enregistré avant traitement. | État transitoire serveur. |
| `PROCESSING` | En cours d'exécution transactionnelle. | En cas de requête concurrente identique, renvoie `409 OPERATION_IN_PROGRESS` (retry court). |
| `APPLIED` | Exécuté avec succès ; renvoie l'objet canonique serveur. | Marque l'item `ACKED` dans `local_sync_queue`, met à jour la table miroir locale. |
| `REJECTED` | Rejet métier définitif (non rejouable). | Marque `REJECTED_PERMANENT`, conserve l'entité locale avec statut `REJECTED` + motif, notifie l'utilisateur. |
| `CONFLICT` | Divergence de version détectée ; résolue selon la matrice de conflit. | Applique la résolution serveur, enregistre l'entrée dans `sync_logs` et notifie l'utilisateur si nécessaire. |
| `FAILED_TEMP` | Erreur technique récupérable. | Passe en `FAILED_RETRYABLE` et replanifie avec backoff exponentiel. |

---

## 4. Contrats de Payloads JSON

### 4.1 Batch Push — `POST /api/v1/sync`

**En-têtes requis** :
- `Authorization: Bearer <sanctum_token>`
- `X-Device-UUID: <uuid_v4>`
- `X-Correlation-ID: <uuid_v4>`

**Requête** :
```json
{
  "device_uuid": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "client_sent_at": "2026-05-12T17:42:10.125Z",
  "operations": [
    {
      "idempotency_key": "11111111-2222-4333-8444-555555555555",
      "client_uuid": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      "entity_type": "ticket",
      "operation_type": "CREATE",
      "client_created_at": "2026-05-12T17:30:00.000Z",
      "base_version": null,
      "payload": {
        "portfolio_uuid": "9f8e7d6c-5b4a-4321-89ab-cdef01234567",
        "ticket_type": "SIMPLE",
        "stake_amount": "25.00",
        "odds_change_policy": "REJECT_ON_LOWER_ODDS",
        "selections": [
          {
            "match_uuid": "550e8400-e29b-41d4-a716-446655440000",
            "market_code": "1X2",
            "selection_code": "HOME",
            "requested_odds": "2.1500"
          }
        ]
      }
    },
    {
      "idempotency_key": "66666666-7777-4888-8999-aaaaaaaaaaaa",
      "client_uuid": "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
      "entity_type": "strategy",
      "operation_type": "UPDATE",
      "client_created_at": "2026-05-12T17:35:00.000Z",
      "base_version": 3,
      "payload": {
        "name": "Value Home Favorites v2",
        "description": "Filtre cotes 1.70 - 2.30 hors top 3",
        "is_active": true
      }
    }
  ]
}
```

**Réponse (`200 OK`)** :
```json
{
  "server_time_utc": "2026-05-12T17:42:11.042Z",
  "batch_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "results": [
    {
      "idempotency_key": "11111111-2222-4333-8444-555555555555",
      "client_uuid": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      "status": "REJECTED",
      "reason_code": "KICKOFF_PASSED_BEFORE_SYNC",
      "message": "Le match a deja commence avant la reception du ticket par le serveur.",
      "server_entity": {
        "uuid": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
        "status": "REJECTED",
        "rejection_reason": "KICKOFF_PASSED_BEFORE_SYNC",
        "server_received_at": "2026-05-12T17:42:11.010Z",
        "match_kickoff_at": "2026-05-12T17:35:00.000Z"
      }
    },
    {
      "idempotency_key": "66666666-7777-4888-8999-aaaaaaaaaaaa",
      "client_uuid": "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
      "status": "APPLIED",
      "reason_code": null,
      "message": null,
      "server_entity": {
        "uuid": "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
        "version": 4,
        "updated_at": "2026-05-12T17:42:11.038Z"
      }
    }
  ]
}
```

### 4.2 Delta Pull — `GET /api/v1/sync/pull`

**Paramètres Query** :
- `cursor` (optionnel, absent ou `null` pour le bootstrap initial) : Jeton opaque encodé en Base64Url contenant `{ "ts": "2026-05-12T17:42:11.000Z", "id": 104920, "schema_v": 1 }`.
- `device_uuid` (requis)
- `limit` (optionnel, défaut `200`, max `500`)

**Réponse (`200 OK`)** :
```json
{
  "server_time_utc": "2026-05-12T17:42:12.110Z",
  "next_cursor": "eyJ0cyI6IjIwMjYtMDUtMTJUMTc6NDI6MTIuMDAwWiIsImlkIjoxMDUwMTAsInNjaGVtYV92IjoxfQ",
  "has_more": false,
  "changes": {
    "portfolios": {
      "upserted": [
        {
          "uuid": "9f8e7d6c-5b4a-4321-89ab-cdef01234567",
          "current_balance": "1125.50",
          "updated_at": "2026-05-12T17:40:00.000Z"
        }
      ],
      "deleted_uuids": []
    },
    "tickets": {
      "upserted": [],
      "deleted_uuids": []
    },
    "matches": {
      "upserted": [],
      "deleted_uuids": []
    },
    "odds_snapshots": {
      "upserted": [],
      "deleted_uuids": []
    },
    "strategies": {
      "upserted": [],
      "deleted_uuids": []
    },
    "backtest_results": {
      "upserted": [],
      "deleted_uuids": []
    }
  }
}
```

---

## 5. Garanties d'UUID et d'Idempotence

1. **Clé d'idempotence (`idempotency_key`)** :
   - Générée une seule fois par le client Flutter lors de l'action utilisateur (UUID v4) et persistée dans `local_sync_queue`.
   - Côté serveur, `sync_operations` impose une contrainte `UNIQUE (user_id, idempotency_key)`.
   - Si le client perd le réseau **après** que le serveur a commité la transaction mais **avant** de recevoir la réponse HTTP `200`, le client réenvoie exactement la même `idempotency_key`. Le serveur détecte l'entrée existante dans `sync_operations` et renvoie la réponse mise en cache (`response_payload_json`) sans réexécuter le débit ni dupliquer le ticket.
2. **Identifiant d'entité (`client_uuid`)** :
   - Pour les entités créables hors ligne (`betting_tickets`, `portfolios`, `strategies`), le `client_uuid` généré par le mobile devient directement le `uuid` canonique côté serveur (validé comme UUID v4 bien formé et unique).
   - Aucun remappage d'ID complexe n'est donc nécessaire entre Drift et MySQL.

---

## 6. Matrice de Résolution des Conflits par Entité

| Entité | Politique de Résolution | Comportement Détaillé | Politique Zéro Écrasement Silencieux |
|---|---|---|---|
| **Matchs, Scores, Stats, Cotes (`Sports` / `Odds`)** | **Server-Wins absolu** | Le client ne mute jamais ces tables. Les deltas serveur remplacent toujours le cache local. | N/A (lecture seule client). |
| **Soldes & Ledger (`portfolios.current_balance`, `portfolio_transactions`)** | **Server-Wins absolu** | Le serveur est seul habilité à créditer/débiter. Les estimations locales disparaissent dès le pull serveur. | Le mobile distingue visuellement *Solde confirmé* vs *Mises en attente*. |
| **Règlements de tickets (`ticket_settlements`, statut `WON`/`LOST`/`VOID`)** | **Server-Wins absolu** | Le serveur applique le résultat officiel et met à jour le client au pull. | Historique complet consultable. |
| **Création de ticket virtuel (`betting_tickets`)** | **Validation Serveur Stricte** | Accepté uniquement si `server_received_at < match.kickoff_at`, solde suffisant, quota OK et politique de cote respectée. Sinon statut `REJECTED`/`EXPIRED`. | **Jamais supprimé** : le ticket rejeté reste affiché avec motif (`KICKOFF_PASSED_BEFORE_SYNC`, `INSUFFICIENT_BALANCE`, `ODDS_CHANGED_BEFORE_SYNC`, `QUOTA_EXCEEDED`) + notification push/in-app. |
| **Stratégies & Brouillons (`strategies`)** | **Optimistic Locking (`version`) + Conflit Journalisé** | Si `base_version == server.version`, mise à jour appliquée (`version + 1`). Si `base_version < server.version` (modifiée entre-temps sur le Web), le serveur renvoie `status: CONFLICT` avec la version serveur courante. | Le client conserve le brouillon local en conflit dans un onglet "Conflits" et propose : *"Garder la version serveur"* ou *"Dupliquer mon brouillon en nouvelle stratégie"*. Aucun écrasement silencieux. |
| **Préférences utilisateur (`user_preferences`)** | **Last-Write-Wins (LWW) par champ + Log** | Comparaison horodatée par champ (`language`, `timezone`, `odds_format`, `theme`) ; le dernier horodatage valide gagne, et la divergence est tracée dans `sync_logs`. | Journalisé dans `sync_logs` (consultable dans les diagnostics). |
| **Portefeuille (métadonnées : nom, description)** | **Last-Write-Wins + Log** | Seules les métadonnées descriptives suivent LWW ; jamais `current_balance` ni `initial_balance`. | Journalisé dans `sync_logs`. |

---

## 7. Politique de Retry, Backoff et Limites de Résilience

| Paramètre | Valeur Canonique | Justification |
|---|---|---|
| **Taille maximale d'un batch Push** | `50` opérations | Limite la durée de transaction HTTP (< 3 s) et prévient les timeouts mobiles. |
| **Backoff exponentiel sur erreur réseau / `5xx`** | `5s → 15s → 45s → 2m → 5m → 15m` (+ jitter aléatoire ±20 %) | Évite l'effet *thundering herd* après une coupure réseau ou un redémarrage API. |
| **Erreurs non rejouables (`400`, `422`, `REJECTED`)** | `0` retry automatique | Bascule immédiate en `REJECTED_PERMANENT` avec message clair à l'utilisateur. |
| **Erreur d'authentification (`401`)** | Pause de la file (non purgée) | Demande une ré-authentification à l'utilisateur ; une fois le nouveau token obtenu, la file reprend. |
| **Curseur expiré / trop ancien (`> 30 jours`)** | Serveur renvoie `410 GONE` (`SYNC_CURSOR_EXPIRED`) | Le client déclenche proprement un *Full Resync Pull* (réinitialisation du cache lecture seule tout en préservant `local_sync_queue`). |
| **Rétention serveur `sync_operations`** | 90 jours en base chaude, puis archivage/purge | Garantit l'idempotence même pour un appareil resté hors ligne plusieurs semaines. |
