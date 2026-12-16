# Workflow — Ingestion & Gouvernance des Données Sportives, Cotes & Résultats

> **Identifiant** : `WF-008` | **Domaine** : Sports/Odds, Results & Admin  
> **Objectif** : Ingérer de façon fiable, planifiée et résiliente les calendriers de matchs, statistiques pré-match, snapshots de cotes et résultats officiels via les interfaces découplées (`SportsDataProviderInterface`, `OddsProviderInterface`, `ResultsProviderInterface`), tout en maîtrisant les quotas fournisseurs, en assurant la déduplication, la transparence `data_origin`, le stockage append-only des `odds_snapshots` et le déclenchement automatique du règlement des tickets.

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteurs** | Planificateur Laravel Scheduler, Workers Redis (`SyncFixturesJob`, `SyncOddsJob`, `SyncResultsJob`), Fournisseurs externes (adaptateurs derrière interfaces), Administrateur (`admin` / `super_admin`) |
| **Préconditions** | Fournisseur configuré et actif dans `data_providers` (identifiants chiffrés AES-256-GCM) ; quota d'appels journaliers du fournisseur non épuisé ; aucune clé secrète exposée hors environnement serveur. |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    participant Cron as Laravel Scheduler / Admin
    participant Queue as Redis Workers (Ingestion)
    participant Guard as ProviderQuota & CircuitBreaker
    participant Ext as Fournisseur Externe (Interfaces)
    participant DB as Base de donnees
    participant Settle as SettleMatchTicketsJob
    participant Alert as Monitoring & Admin Alerts

    Cron->>Queue: Declenchement planifie (Fixtures / Odds / Results) ou POST /admin/providers/{id}/sync
    Queue->>Guard: Verification quota journalier + rate limit fournisseur + etat Circuit Breaker
    alt Quota atteint ou Circuit Breaker ouvert
        Guard-->>Alert: Log warning + report au prochain creneau
    else Appel autorise
        Queue->>Ext: Requete HTTPS (cle API dechiffree en memoire, timeout 10s)
        Ext-->>Queue: Payload JSON externe (matchs, cotes ou scores officiels)
        Queue->>Queue: Normalisation DTO + validation schema + mapping external_id -> UUID BETLAB
        Queue->>DB: Deduplication UPSERT sports/competitions/teams/matches (data_origin="live_provider")
        opt Flux Cotes (OddsProviderInterface)
            Queue->>DB: Verification variation cote vs dernier snapshot
            Queue->>DB: INSERT append-only odds_snapshots (odds DECIMAL(10,4), captured_at UTC, data_origin)
        end
        opt Flux Resultats (ResultsProviderInterface)
            Queue->>DB: Verification coherence score (pas d'anomalie ex. score negatif ou match futur termine)
            Queue->>DB: UPSERT match_results + UPDATE matches SET status="finished"
            Queue->>Settle: Dispatch SettleMatchTicketsJob(match_id)
        end
        Queue->>DB: INSERT provider_sync_logs (duration_ms, items_processed, errors_count, quota_remaining)
    end
```

---

## 3. Cadence d'ingestion et responsabilités par interface

| Interface | Fréquence planifiée | Rôle & données traitées |
| :--- | :--- | :--- |
| **`SportsDataProviderInterface`** | Toutes les 6 heures (calendrier) + 1x/jour (référentiel) | Sports, pays, compétitions, équipes, calendrier des matchs à venir (`kickoff_at` UTC), statistiques d'équipe point-in-time pré-match. |
| **`OddsProviderInterface`** | Toutes les 15 min (matchs < 24h), toutes les 60 min (matchs J+1 à J+7) + capture de clôture à `kickoff_at - 2 min` | Cotes des 9 marchés canoniques en `DECIMAL(10,4)`. Stockage strictement **append-only** dans `odds_snapshots` (aucun `UPDATE` sur une cote historique) afin de préserver la courbe d'évolution et la *Closing Line Value (CLV)*. |
| **`ResultsProviderInterface`** | Toutes les 5 min sur les matchs ayant dépassé `kickoff_at + 95 min` jusqu'à statut final officiel | Scores mi-temps (`ht_home`, `ht_away`), temps réglementaire (`ft_home`, `ft_away`), statuts exceptionnels (`postponed`, `abandoned`, `cancelled`). |

---

## 4. Déduplication, `data_origin` et contrôle qualité

### 4.1 Déduplication multi-fournisseurs
- Une table de correspondance `external_entity_mappings (provider_id, entity_type, external_id, internal_uuid)` garantit qu'un même match ou une même équipe n'est jamais dupliqué même si deux fournisseurs (ex. un pour les fixtures, un autre pour les cotes) sont combinés.
- En cas de changement d'horaire de coup d'envoi (`kickoff_at`) annoncé par la ligue avant le début du match, la mise à jour est journalisée et propagée aux clients via `GET /api/v1/sync/pull`.

### 4.2 Transparence impérative de `data_origin`
- Toute ligne insérée par un fournisseur officiel reçoit `data_origin = "live_provider"`.
- Les jeux de données historiques importés en batch pour le backtesting reçoivent `data_origin = "verified_historical"`.
- Les données de démonstration ou de tests automatisés reçoivent `data_origin = "synthetic_dev"` et sont **strictement interdites** d'être présentées comme des données officielles.
- Toute saisie ou correction effectuée depuis le back-office admin reçoit `data_origin = "manual_admin"` avec entrée obligatoire dans `audit_logs`.

### 4.3 Détection d'anomalies et alertes automatiques

Un contrôleur de qualité (`DataAnomalyDetector`) vérifie chaque lot ingéré et lève une alerte dans le tableau de bord Admin (`GET /api/v1/admin/providers/logs`) lorsque :
1. **Cote aberrante** : `odds < 1.0100` ou `odds > 500.0000`, ou variation brutale > 40 % en moins de 10 minutes (mise en quarantaine du snapshot pour revue).
2. **Résultat manquant (Stale Match)** : Match toujours non réglé plus de 4 heures après `kickoff_at` alors qu'il existe des tickets `open` dessus.
3. **Correction de score post-finalisation** : Si le fournisseur renvoie un score différent après un statut déjà `finished`, le système **ne réécrit pas silencieusement** les tickets déjà réglés ; il crée une alerte critique `RESULT_DISCREPANCY` invitant un administrateur à déclencher le workflow de re-règlement audité (`WF-004`).
4. **Quota fournisseur critique** : Consommation > 85 % du quota journalier -> bascule automatique en mode économie (réduction fréquence sur matchs lointains J+3..J+7, priorité absolue aux résultats officiels et cotes < 6h).

---

## 5. Résilience et dégradation gracieuse

- **Circuit Breaker** : Après 5 échecs HTTP `5xx` ou timeouts consécutifs sur un fournisseur, le circuit s'ouvre pendant 5 minutes pour éviter d'engorger les workers Redis ; reprise progressive en mode *half-open*.
- **Isolation des pannes** : Une indisponibilité du fournisseur de cotes n'empêche ni l'exécution des backtests sur données historiques ni le règlement des matchs terminés si le fournisseur de résultats est distinct.
- **Déclenchement manuel Admin** : Un `admin` peut forcer une synchronisation ciblée (`POST /api/v1/admin/providers/{id}/sync` avec filtre compétition/date) ; l'action est exécutée en asynchrone (`202 Accepted`) et tracée dans `audit_logs`.
