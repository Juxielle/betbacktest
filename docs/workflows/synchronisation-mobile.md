# Workflow — Synchronisation Mobile Offline-First (Flutter Drift ↔ API Laravel)

> **Identifiant** : `WF-007` | **Domaine** : Mobile Sync, Bankroll & Simulation  
> **Objectif** : Permettre à l'application mobile Flutter (Riverpod + Drift SQLite) d'opérer hors connexion de manière fluide, de mettre en file locale les mutations ordonnées, de les pousser en lot idempotent via `POST /api/v1/sync` au retour réseau, d'appliquer côté serveur les règles strictes de pré-match (`KICKOFF_PASSED_BEFORE_SYNC`) et de résolution de conflits, puis de récupérer l'état delta via `GET /api/v1/sync/pull`.

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteurs** | Application Mobile Flutter (Drift SQLite + Workmanager), API Laravel (`/api/v1/sync*`), Base de données serveur |
| **Préconditions** | Utilisateur authentifié par Sanctum Bearer Token valide dans `flutter_secure_storage` ; en-tête `X-Device-UUID` correspondant à un appareil non révoqué dans `user_devices` ; `Idempotency-Key` obligatoire sur `POST /api/v1/sync`. |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    actor User as Utilisateur Mobile (Hors ligne)
    participant App as Flutter (Drift SQLite + Outbox)
    participant WM as Workmanager / Connectivity
    participant API as API Laravel (/api/v1/sync)
    participant DB as Base de donnees Serveur

    Note over User,App: Mode Hors Ligne (Offline)
    User->>App: Cree portefeuille / brouillon ticket / validation ticket offline / modif preference
    App->>App: Ecriture locale optimiste (client_temp_id) + INSERT sync_outbox (client_mutation_id UUID, status="pending")

    Note over WM,API: Retour de connectivite ou reveil periodique Workmanager
    WM->>App: Reseau disponible -> declenchement SyncCoordinator
    App->>API: POST /api/v1/sync (mutations[] max 100) [Idempotency-Key, X-Device-UUID, Bearer]
    API->>API: Verification Token + X-Device-UUID actif + Idempotency-Key batch
    loop Pour chaque mutation (triee par sequence client)
        API->>DB: Verification deduplication (user_id, client_mutation_id)
        alt Deja traitee precedemment
            API->>API: Retourne resultat precedent (status="already_applied")
        else Mutation "ticket_validate"
            API->>DB: Verification kickoff_at > NOW() UTC (heure serveur autoritative)
            alt Match deja commence
                API->>API: Resultat status="rejected", error_code="KICKOFF_PASSED_BEFORE_SYNC"
            else Pre-match OK & solde OK
                API->>DB: Transaction ACID (FOR UPDATE + odds_snapshot + stake_lock)
                API->>API: Resultat status="applied" + mapping (client_temp_id -> server_id)
            end
        else Autre mutation (portfolio, draft, strategy, preference)
            API->>DB: Controle quota/policy/version + application ou conflit
        end
    end
    API-->>App: 200 OK { data: { batch_id, server_timestamp, results[] } }

    App->>App: Remplacement client_temp_id -> server_id dans Drift + marquage outbox (applied / rejected)
    opt Mutations rejetees (ex. KICKOFF_PASSED_BEFORE_SYNC)
        App->>User: Notification locale explicite + annulation optimiste locale
    end

    Note over App,API: Recuperation differentielle (Delta Pull)
    App->>API: GET /api/v1/sync/pull?since=<last_sync_cursor>&per_page=100 [X-Device-UUID]
    API->>DB: Requete entites modifiees/supprimees pour user_id depuis cursor
    API-->>App: 200 OK { data: { portfolios, tickets, strategies, notifications, deleted_ids }, meta: { next_cursor, has_more } }
    App->>App: Upsert atomique Drift SQLite + sauvegarde next_cursor + rafraichissement Riverpod
```

---

## 3. Déroulement étape par étape

1. **Enregistrement hors ligne dans Drift SQLite** :
   - Les actions supportées hors ligne sont : création de portefeuille, création/édition de brouillon de ticket, intention de validation de ticket, modification de préférences et marquage de notifications comme lues.
   - Chaque mutation génère un `client_mutation_id` (UUID v4) et, pour les créations, un `client_temp_id` (ex. `tmp_pf_<uuid>`) stockés dans la table locale `sync_outbox` avec un numéro de séquence monotone.
2. **Déclenchement de la synchronisation** :
   - Automatique dès détection du retour réseau (`connectivity_plus`) ou périodique en arrière-plan via **Workmanager** (backoff exponentiel en cas d'échec réseau).
   - L'utilisateur peut également déclencher une synchronisation manuelle (Pull-to-Refresh) et consulter l'état via `GET /api/v1/sync/status`.
3. **Push par lots (`POST /api/v1/sync`)** :
   - Lots bornés à **100 mutations maximum** par requête (`SYNC_BATCH_TOO_LARGE` au-delà).
   - Le serveur exécute chaque mutation dans l'ordre, en remplaçant en mémoire les références à un `client_temp_id` créé plus tôt dans le même lot par son nouveau `server_id` (ex. création d'un portefeuille puis d'un ticket dans ce portefeuille dans le même batch).
   - Déduplication à double niveau : `Idempotency-Key` au niveau du lot ET `UNIQUE(user_id, client_mutation_id)` au niveau unitaire dans `sync_mutations_log` (rétention 7 jours).
4. **Règles d'arbitrage et résolution de conflits côté serveur** :
   - **Tickets pré-match (Règle de sécurité absolue)** : Le serveur utilise **exclusivement son horloge UTC autoritative (`NOW()`)**, jamais l'horloge du téléphone (qui peut être déréglée ou manipulée). Si un match a débuté avant la réception du batch -> mutation rejetée avec `KICKOFF_PASSED_BEFORE_SYNC`.
   - **Solde et ledger** : Le serveur est toujours source de vérité unique (`Server Wins`). Si le solde disponible ne couvre plus la mise (ex. ticket validé entre-temps sur le Web SPA) -> rejet `INSUFFICIENT_BALANCE`.
   - **Préférences & notifications lues** : Résolution *Last-Write-Wins* bornée par horodatage serveur ou fusion idempotente (marquer lu reste toujours lu).
   - **Stratégies / brouillons édités en parallèle (Web + Mobile)** : Contrôle optimiste via `base_version`. Si le serveur détient une version plus récente -> rejet `SYNC_CONFLICT_VERSION_MISMATCH` retournant la version serveur afin que l'UI propose de conserver ou dupliquer.
5. **Réconciliation locale & Mapping d'ID** :
   - Flutter met à jour atomiquement sa base Drift SQLite : remplace les `client_temp_id` par les `server_id`, purge les mutations `applied`, annule les écritures optimistes des mutations `rejected` et affiche un bandeau clair à l'utilisateur pour chaque ticket rejeté (ex. *« 1 ticket hors ligne n'a pas pu être validé car le match avait déjà commencé »*).
6. **Delta Pull (`GET /api/v1/sync/pull`)** :
   - Récupération paginée par curseur opaque des portefeuilles, soldes recalculés, tickets réglés pendant l'absence réseau, rapports de backtests terminés et `deleted_ids`.
   - Si le curseur a expiré (> 30 jours hors ligne -> `410 SYNC_CURSOR_EXPIRED`), Flutter lance proprement une réhydratation complète (Full Resync) sans perdre l'outbox non poussée.

---

## 4. Cas d'erreur et sécurité appareil

| Scénario | Code HTTP / Erreur | Comportement client Flutter |
| :--- | :--- | :--- |
| Appareil révoqué à distance pendant l'absence réseau | `401 AUTH_DEVICE_REVOKED` | Arrêt sync, purge `flutter_secure_storage` + cache sensible Drift, retour écran connexion |
| Perte réseau au milieu de la réponse `POST /sync` | Timeout réseau | Retry avec **le même `Idempotency-Key` et les mêmes `client_mutation_id`** -> aucune duplication côté serveur |
| Horloge téléphone reculée volontairement | `KICKOFF_PASSED_BEFORE_SYNC` | Rejet strict basé sur `NOW()` UTC serveur |
| Changement de compte utilisateur sur le même téléphone | Local check | `purgeLocalUserData()` obligatoire avant d'hydrater le nouveau compte |
