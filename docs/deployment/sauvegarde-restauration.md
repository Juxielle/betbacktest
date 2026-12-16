# Stratégie de Sauvegarde, Restauration & Continuité — BETLAB

> **Objectif** : Garantir la résilience des données utilisateurs, de l'historique immuable des snapshots de cotes (`odds_snapshots`), des backtests et de l'intégrité comptable du ledger virtuel (`bankroll_transactions`) en cas d'incident matériel, logiciel ou humain.

---

## 1. Objectifs RPO / RTO

| Environnement | RPO (Perte max de données tolérée) | RTO (Temps max de rétablissement) | Criticité |
| :--- | :---: | :---: | :---: |
| **`production` — MySQL 8 (Base principale)** | **`<= 5 minutes`** (via Binary Logs PITR) | **`<= 30 minutes`** | **Critique (Tier 0)** |
| **`production` — Redis 7 (Queues & Cache)** | **`<= 1 minute`** (AOF `everysec`) | **`<= 10 minutes`** | Élevée (Tier 1) |
| **`production` — Stockage Objet (Exports)** | `0` (réplication multi-AZ S3) | `<= 15 minutes` | Standard (Tier 2) |
| **`staging`** | `24 heures` | `<= 2 heures` | Non critique |

---

## 2. Stratégie de Sauvegarde MySQL 8.0

### 2.1 Double mécanisme : Dump Logique + Point-In-Time Recovery (PITR)
1. **Sauvegarde logique quotidienne complète (`mysqldump`)** :
   - Planifiée chaque nuit à **02h30 UTC** (fenêtre de faible trafic), exécutée préférentiellement depuis le **Read Replica** pour zéro impact sur le Primary.
   - Options obligatoires garantissant la cohérence transactionnelle InnoDB sans verrouiller les écritures :
     ```bash
     mysqldump \
       --single-transaction \
       --quick \
       --routines \
       --triggers \
       --events \
       --set-gtid-purged=OFF \
       --hex-blob \
       --default-character-set=utf8mb4 \
       -h "${DB_BACKUP_HOST}" -u "${DB_BACKUP_USER}" "${DB_DATABASE}" \
       | zstd -9 \
       | age -r "${BACKUP_PUBLIC_KEY}" \
       > "/var/backups/betlab/mysql_full_$(date -u +%Y%m%dT%H%M%SZ).sql.zst.age"
     ```
2. **Archivage continu des Binary Logs (PITR)** :
   - `log_bin = ON`, `binlog_format = ROW`, `binlog_expire_logs_seconds = 604800` (7 jours locaux + archivage toutes les 5 minutes vers le stockage objet chiffré).
   - Permet de restaurer la base à la **seconde exacte** précédant une corruption ou une suppression accidentelle.

### 2.2 Chiffrement, Stockage Off-Site & Rétention

| Type de Sauvegarde | Fréquence | Chiffrement | Stockage | Rétention |
| :--- | :--- | :--- | :--- | :---: |
| **Snapshot / Dump quotidien** | 1x / jour (02h30 UTC) | `age` / AES-256-GCM + SSE-KMS | Bucket S3 région secondaire (Object Lock / WORM) | **30 jours** |
| **Binary Logs (PITR)** | Continu (toutes les 5 min) | SSE-KMS | Bucket S3 dédié | **14 jours** |
| **Archive mensuelle** | 1er du mois (03h00 UTC) | `age` / AES-256-GCM + SSE-KMS | Stockage froid (Glacier / Archive) | **12 mois** |

> **Immutabilité anti-ransomware** : le bucket de sauvegarde off-site est configuré en mode **Object Lock (Compliance/Governance)** avec des identifiants IAM en écriture seule (*write-only*) depuis le serveur de backup (impossible de supprimer les sauvegardes existantes même si le serveur applicatif est compromis).

---

## 3. Persistance & Reprise Redis 7

- **Instance Queue / Locks** :
  - `appendonly yes` + `appendfsync everysec` (AOF) combiné à des snapshots RDB (`save 900 1`, `save 300 10`).
  - `maxmemory-policy noeviction` (aucune perte silencieuse de job `SettleMatchTicketsJob`).
- **Instance Cache** :
  - Reconstructible à froid à 100 % depuis MySQL ; aucune dépendance critique sur un backup Redis pour les données durables.
  - En cas de perte totale des queues Redis : une commande de réconciliation `php artisan betlab:reconcile-pending-settlements` re-détecte tous les matchs `finished` ayant encore des tickets `validated` et re-dispatche les jobs de règlement de manière idempotente.

---

## 4. Procédure Pas-à-Pas de Restauration & Vérification d'Intégrité Ledger

### 4.1 Workflow de restauration (Runbook d'urgence)

```mermaid
flowchart TD
    INC["1. Détection Incident & Gel Écritures (Mode Maintenance)"] --> PREP["2. Provisionner / Isoler Base Cible Propre"]
    PREP --> FETCH["3. Télécharger & Déchiffrer Dernier Dump Valide + Binlogs"]
    FETCH --> RESTORE["4. Importer Dump SQL puis Rejouer Binlogs jusqu'à T-1s"]
    RESTORE --> CHECK["5. Exécuter Vérification Intégrité Ledger & DECIMAL"]
    CHECK --> RECON["6. Réconcilier Règlements En Attente & Webhooks SaaS"]
    RECON --> SMOKE["7. Tests Smoke API (/health, Lecture, Simulation Test)"]
    SMOKE --> LIVE["8. Bascule Trafic & Levée Maintenance"]
```

### 4.2 Commandes de restauration MySQL 8
```bash
# 1. Activer le mode maintenance applicatif et stopper les workers
php artisan down --retry=60 --secret="${MAINTENANCE_BYPASS_TOKEN}"
supervisorctl stop betlab-workers:*

# 2. Télécharger et déchiffrer la sauvegarde depuis S3
aws s3 cp "s3://betlab-backups-offsite/mysql/mysql_full_20260615T023000Z.sql.zst.age" /tmp/restore.sql.zst.age
age -d -i /secure/keys/backup_private.key /tmp/restore.sql.zst.age | zstd -d > /tmp/restore.sql

# 3. Restaurer le dump complet dans la base cible
mysql -h "${DB_HOST}" -u "${DB_ADMIN_USER}" -p "${DB_DATABASE}" < /tmp/restore.sql

# 4. (Optionnel PITR) Rejouer les binary logs jusqu'à l'instant exact avant incident (UTC)
mysqlbinlog --stop-datetime="2026-06-15 14:22:00" \
  /tmp/binlogs/mysql-bin.000142 /tmp/binlogs/mysql-bin.000143 \
  | mysql -h "${DB_HOST}" -u "${DB_ADMIN_USER}" -p "${DB_DATABASE}"

# 5. Nettoyer les fichiers temporaires déchiffrés
shred -u /tmp/restore.sql /tmp/restore.sql.zst.age
```

### 4.3 Contrôle Obligatoire d'Intégrité Post-Restauration (Ledger Audit)
Avant de rouvrir le trafic aux utilisateurs, les vérifications SQL/Artisan suivantes doivent retourner **zéro anomalie** :

```sql
-- 1. Vérification comptable stricte : initial_balance + SUM(transactions) == current_balance
SELECT
    b.id AS bankroll_id,
    b.initial_balance,
    b.current_balance,
    COALESCE(SUM(t.amount), 0.00) AS ledger_delta,
    (b.initial_balance + COALESCE(SUM(t.amount), 0.00)) AS expected_balance
FROM bankrolls b
LEFT JOIN bankroll_transactions t ON t.bankroll_id = b.id
GROUP BY b.id, b.initial_balance, b.current_balance
HAVING b.current_balance <> (b.initial_balance + COALESCE(SUM(t.amount), 0.00));

-- 2. Vérification absence de solde virtuel négatif
SELECT COUNT(*) AS negative_bankrolls FROM bankrolls WHERE current_balance < 0.00;

-- 3. Vérification absence de données synthétiques en production
SELECT COUNT(*) AS leaked_synthetic_matches FROM matches WHERE data_origin = 'synthetic_dev';
```

Ensuite, relancer la réconciliation idempotente applicative :
```bash
php artisan betlab:audit-ledger --strict
php artisan betlab:reconcile-pending-settlements
php artisan queue:restart
supervisorctl start betlab-workers:*
php artisan up
```

---

## 5. Tests Périodiques de Restauration (Game Days)

Une sauvegarde non testée est considérée comme inexistante :
- **Test automatisé mensuel** : un job CI/Infra mensuel restaure automatiquement la dernière sauvegarde chiffrée de production dans un conteneur éphémère isolé (anonymisé), exécute les 3 requêtes d'audit ci-dessus, vérifie le temps de restauration (`< RTO`), détruit l'instance et publie un rapport horodaté.
- **Exercice trimestriel PITR** : simulation planifiée d'une récupération à l'instant `T` avec mesure réelle du RTO/RPO et mise à jour du présent runbook.
