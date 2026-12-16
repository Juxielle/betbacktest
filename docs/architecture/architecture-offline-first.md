# Architecture Offline-First — Spécification d'Ingénierie

> **Portée** : Client Mobile Flutter (Drift / SQLite) ↔ Backend Laravel 12  
> **Objectif** : Permettre une continuité d'usage fluide sans réseau tout en préservant une **intégrité métier 100 % autoritaire côté serveur**.

---

## 1. Philosophie Offline-First de BETLAB

Le mode Offline-First de BETLAB repose sur une séparation rigoureuse entre :

1. **L'état local optimiste / en attente (`local_pending`)** : L'utilisateur peut consulter ses données en cache, éditer des préférences ou brouillons de stratégies, et préparer/enregistrer un ticket virtuel pré-match même dans un train ou sans réseau.
2. **L'état confirmé autoritaire (`server_confirmed`)** : Seul le backend Laravel valide définitivement un ticket, vérifie l'horaire réel de coup d'envoi (`server_received_at < match.kickoff_at`), débite le ledger immuable `portfolio_transactions`, exécute le règlement (`ticket_settlements`) et lance les backtests.

> **Règle d'or** : Une action hors ligne n'est **jamais** silencieusement supprimée ni écrasée. Si le serveur la rejette (ex. match déjà commencé avant la synchronisation), elle reste visible dans l'historique utilisateur avec son statut final (`EXPIRED` ou `REJECTED`) et une raison explicite traduite.

---

## 2. Matrice des Fonctionnalités : Offline vs Online-Only

| Fonctionnalité | Disponibilité Offline | Comportement Offline | Règle à la Reconnexion |
|---|---|---|---|
| **Consultation des matchs, équipes, stats, cotes en cache** | ✅ Lecture seule | Lit Drift SQLite avec horodatage `cached_at` visible ("Cotes mises à jour il y a 25 min"). | Delta pull met à jour scores, statuts et cotes. |
| **Consultation des portefeuilles & transactions** | ✅ Lecture seule | Affiche le dernier solde confirmé + un indicateur de solde *estimé* si des tickets `PENDING_SYNC` existent. | Solde serveur remplace toujours l'estimation locale. |
| **Placement d'un ticket virtuel pré-match** | ✅ File d'attente locale | Vérifie localement `local_now < cached_kickoff_at` (UX uniquement), génère un `client_uuid`, enregistre le ticket local en statut `PENDING_SYNC` et ajoute une opération dans `local_sync_queue`. | Serveur vérifie `server_received_at < match.kickoff_at`, solde réel et quotas. Accepté (`OPEN`) ou rejeté (`REJECTED` / `EXPIRED`, code `KICKOFF_PASSED_BEFORE_SYNC`). |
| **Création / modification de brouillon de stratégie** | ✅ Lecture / Écriture | Enregistré localement avec `sync_status = PENDING_SYNC` et version locale. | Synchronisé vers le serveur (Last-Write-Wins horodaté avec journal de conflit si modifié sur le Web entre-temps). |
| **Modification des préférences utilisateur** | ✅ Lecture / Écriture | Appliqué immédiatement dans l'UI + mis en file `local_sync_queue`. | Synchronisé vers le serveur. |
| **Consultation de rapports de backtests déjà téléchargés** | ✅ Lecture seule | Métriques, courbe d'équité agrégée et échantillon des paris mis en cache dans Drift. | Mise à jour si nouveau run terminé. |
| **Lancement d'un nouveau Backtest (`strategy_run`)** | ⚠️ File ou Online-only | Peut être mis en intention (`PENDING_SYNC`) ou bloqué avec message clair "Connexion requise pour exécuter le moteur quantitatif". **Recommandation V1 : Online-only** (création brouillon stratégie autorisée offline, lancement du run online). | Lancement dès connexion rétablie si l'utilisateur confirme. |
| **Règlement d'un ticket (`settlement`)** | ❌ Online-only (Serveur) | Impossible localement. Les tickets restent `OPEN` jusqu'au pull serveur. | Delta pull applique le statut `WON`/`LOST`/`VOID` et les transactions serveur. |
| **Gestion abonnement / paiement / coupon** | ❌ Online-only | Écran lecture seule du plan en cache ; boutons d'achat/upgrade désactivés hors ligne. | Réactivés dès retour réseau. |
| **Authentification initiale (Login / Register)** | ❌ Online-only | Impossible sans serveur. Une session existante (token valide dans `flutter_secure_storage`) reste utilisable hors ligne. | Renouvellement / contrôle de révocation à la reconnexion. |

---

## 3. Schéma de la Base Locale Drift (SQLite)

### 3.1 Tables de Cache de Lecture (Miroir Partiel du Serveur)

Toutes les tables miroirs portent les colonnes techniques `synced_at_utc` et `server_updated_at_utc` pour le suivi de fraîcheur. Les valeurs décimales sont stockées en `TEXT`.

| Table Drift | Clé Primaire Locale | Contenu & Fenêtre de Rétention Locale |
|---|---|---|
| `cached_sports` | `id` (int) | Tous les sports actifs (faible volume). |
| `cached_competitions` | `id` (int) | Compétitions actives et suivies par l'utilisateur. |
| `cached_teams` | `id` (int) | Équipes des compétitions synchronisées. |
| `cached_matches` | `uuid` (text) | Fenêtre glissante : **J-30 à J+14** + tout match référencé par un ticket de l'utilisateur. |
| `cached_match_statistics` | `match_uuid` (text) | Statistiques résumées JSON des matchs en cache. |
| `cached_odds_snapshots` | `uuid` (text) | Dernier snapshot pré-match connu par `(match_uuid, market_code, selection_code)` pour les matchs à venir. |
| `cached_portfolios` | `uuid` (text) | Tous les portefeuilles virtuels de l'utilisateur connecté. |
| `cached_portfolio_transactions` | `uuid` (text) | 200 dernières transactions par portefeuille. |
| `cached_tickets` | `client_uuid` (text) | Tous les tickets locaux (`PENDING_SYNC`) + tickets serveur des 90 derniers jours. |
| `cached_ticket_selections` | `uuid` (text) | Sélections rattachées aux `cached_tickets`. |
| `cached_strategies` | `client_uuid` (text) | Toutes les stratégies et leurs groupes/conditions sérialisés. |
| `cached_backtest_results` | `run_uuid` (text) | 20 derniers rapports de backtests terminés (métriques + points de courbe d'équité). |

### 3.2 Tables Techniques de Synchronisation Locale

#### Table `local_sync_queue`
| Colonne | Type SQLite | Description |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Ordre strict FIFO local. |
| `client_uuid` | `TEXT NOT NULL` | UUID v4 de l'entité créée/modifiée côté client. |
| `idempotency_key` | `TEXT NOT NULL UNIQUE` | Clé unique d'opération (UUID v4) transmise au serveur. |
| `entity_type` | `TEXT NOT NULL` | `ticket`, `portfolio`, `strategy`, `user_preference`. |
| `operation_type` | `TEXT NOT NULL` | `CREATE`, `UPDATE`, `DELETE`. |
| `payload_json` | `TEXT NOT NULL` | Charge utile JSON complète de la mutation. |
| `status` | `TEXT NOT NULL` | `PENDING`, `IN_FLIGHT`, `ACKED`, `FAILED_RETRYABLE`, `REJECTED_PERMANENT`, `CONFLICT`. |
| `retry_count` | `INTEGER NOT NULL DEFAULT 0` | Nombre de tentatives réseau échouées. |
| `next_retry_at_utc` | `TEXT NULL` | Date minimale de prochaine tentative (backoff exponentiel). |
| `error_code` | `TEXT NULL` | Code métier serveur (ex. `KICKOFF_PASSED_BEFORE_SYNC`, `INSUFFICIENT_BALANCE`). |
| `error_message` | `TEXT NULL` | Message explicatif à afficher à l'utilisateur. |
| `created_at_utc` | `TEXT NOT NULL` | Horodatage local de création de l'action. |
| `updated_at_utc` | `TEXT NOT NULL` | Dernière mise à jour locale. |

#### Table `sync_metadata`
| Colonne | Type SQLite | Description |
|---|---|---|
| `scope_key` | `TEXT PRIMARY KEY` | Ex. `global_delta`, `sports_catalog`, `user_portfolio`, `backtest_cache`. |
| `last_cursor` | `TEXT NULL` | Curseur opaque renvoyé par `GET /api/v1/sync/pull`. |
| `last_synced_at_utc` | `TEXT NULL` | Horodatage UTC de la dernière synchronisation réussie. |
| `last_server_time_utc` | `TEXT NULL` | Dernière heure serveur connue (permet de détecter une dérive d'horloge appareil). |

#### Table `sync_logs`
| Colonne | Type SQLite | Description |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Identifiant local du journal. |
| `direction` | `TEXT NOT NULL` | `PUSH` ou `PULL`. |
| `batch_id` | `TEXT NOT NULL` | UUID de corrélation du lot. |
| `items_count` | `INTEGER NOT NULL` | Nombre d'opérations ou d'enregistrements traités. |
| `outcome` | `TEXT NOT NULL` | `SUCCESS`, `PARTIAL_CONFLICT`, `NETWORK_ERROR`, `AUTH_ERROR`. |
| `details_json` | `TEXT NULL` | Résumé diagnostic (sans secrets ni tokens). |
| `created_at_utc` | `TEXT NOT NULL` | Horodatage UTC. |

---

## 4. Intégrité du Pre-Match Cutoff & Horloge Appareil

L'un des risques majeurs d'une application de simulation de paris hors ligne est le **post-dating** (un utilisateur recule l'horloge de son téléphone ou joue hors ligne après avoir vu le résultat d'un match, puis reconnecte son appareil).

### Mesures de Protection Non Contournables (RG-OFF-01 à RG-OFF-04)

1. **RG-OFF-01 — Autorité absolue de l'horloge serveur** : Le backend ignore totalement l'horodatage `client_created_at` pour décider de l'acceptation d'un ticket pré-match. Seul `server_received_at` (instant réel d'arrivée sur le serveur API) est comparé à `match.kickoff_at` pour **chaque sélection** du ticket :
   $$\text{Accepté} \iff \forall s \in \text{selections},\; \text{server\_received\_at} < (s.\text{match.kickoff\_at} - \text{cutoff\_seconds})$$
2. **RG-OFF-02 — Rejet explicite sans perte** : Si au moins une sélection viole la règle ci-dessus, le ticket est persisté côté serveur au statut `REJECTED` (ou `EXPIRED`) avec le code `KICKOFF_PASSED_BEFORE_SYNC`, aucune écriture de débit n'est faite sur `portfolios`, et le client affiche une notification dédiée.
3. **RG-OFF-03 — Détection de dérive d'horloge côté mobile** : À chaque réponse API, le serveur renvoie l'en-tête `X-Server-Time-UTC`. Si l'écart avec l'horloge de l'appareil dépasse 120 secondes, l'application mobile affiche un avertissement `"Horloge de l'appareil désynchronisée — certains paris hors ligne risquent d'être rejetés"`.
4. **RG-OFF-04 — Réévaluation de la cote à la synchronisation** : Si la cote capturée hors ligne a évolué entre-temps sur le serveur, deux comportements configurables par préférence utilisateur (`user_preferences.odds_change_policy`) s'appliquent :
   - `ACCEPT_ANY_ODDS` : Le serveur verrouille la cote courante pré-match valide au moment de la réception (`server_received_at`).
   - `REJECT_ON_LOWER_ODDS` (par défaut) : Si la cote actuelle est inférieure à la cote demandée hors ligne, le ticket est rejeté avec le code `ODDS_CHANGED_BEFORE_SYNC`.

---

## 5. État Local Optimiste vs État Serveur Confirmé

```mermaid
stateDiagram-v2
    [*] --> LOCAL_DRAFT : Preparation dans Bet Slip
    LOCAL_DRAFT --> PENDING_SYNC : Validation hors ligne (client_uuid genere)
    PENDING_SYNC --> SYNCING : Connexion detectee (Push batch)
    SYNCING --> PENDING_SYNC : Erreur reseau / 5xx (Retry backoff)
    SYNCING --> SERVER_OPEN : Accepte par le serveur (avant kickoff & solde OK)
    SYNCING --> SERVER_REJECTED : Rejete (KICKOFF_PASSED / INSUFFICIENT_BALANCE / ODDS_CHANGED)
    SERVER_OPEN --> SERVER_SETTLED : Match termine (Pull delta -> WON / LOST / VOID)
```

### Affichage UI Distingué
- **Solde de portefeuille** :
  - `Solde confirmé : 1 000,00 VCRED` (valeur serveur exacte)
  - `Mises en attente de sync : -50,00 VCRED` (somme locale des tickets `PENDING_SYNC`)
  - `Disponible estimé : 950,00 VCRED`
- **Badge visuel par ticket** :
  - `PENDING_SYNC` : Icône nuage barré / horloge ambre ("En attente de validation serveur").
  - `SERVER_REJECTED` : Bandeau explicatif rouge/ambre avec motif exact et bouton "Compris / Archiver".

---

## 6. Stratégie pour le Jeu de Données Historique Local (V1 vs V2)

| Dimension | Stratégie V1 (Retenue pour Lancement) | Évolution V2 (Optionnelle) |
|---|---|---|
| **Jeu de données historique local** | **Lecture seule en cache** : seuls les résultats agrégés de backtests déjà exécutés sur le serveur (`cached_backtest_results`, courbe d'équité et 200 derniers paris échantillonnés) sont stockés dans Drift. | Téléchargement optionnel de packs historiques compressés par ligue/saison (SQLite en lecture seule) pour pré-filtrage rapide. |
| **Exécution du moteur de backtest** | **100 % Serveur (Laravel Queue `backtesting`)**. Garantit une exactitude mathématique identique Web/Mobile, zéro duplication de code et respect strict des quotas d'abonnement. | Le calcul officiel reste 100 % serveur ; le pack local sert uniquement à l'exploration statistique hors ligne. |
| **Empreinte stockage mobile** | `< 35 Mo` en usage standard grâce à la purge automatique hors fenêtre J-30 / J+14. | Quota de stockage paramétrable par l'utilisateur (`100 Mo` à `500 Mo`) avec purge LRU. |

---

## 7. Cycle de Vie du Cache & Déconnexion

- **Purge glissante automatique** : Exécutée au démarrage de l'app (au maximum une fois par 24 h) pour supprimer les matchs et snapshots de cotes antérieurs à `J-30` non liés à un ticket actif.
- **Déconnexion volontaire (`Logout`)** :
  - Si `local_sync_queue` contient des éléments `PENDING`, l'app avertit l'utilisateur : *"Vous avez X actions non synchronisées. Se déconnecter maintenant les supprimera définitivement."*
  - Après confirmation, toutes les tables Drift liées à l'utilisateur et les tokens dans `flutter_secure_storage` sont intégralement effacés (protection des appareils partagés).
