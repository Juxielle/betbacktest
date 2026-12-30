#!/usr/bin/env bash
set -euo pipefail

# BETLAB Automated MySQL 8 Logical Backup (Single Transaction + SHA-256 + Retention)
BACKUP_DIR="${BACKUP_DIR:-/var/backups/betlab/mysql}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_DATABASE="${DB_DATABASE:-betlab}"
DB_USERNAME="${DB_USERNAME:-betlab}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/${DB_DATABASE}_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
umask 077

echo "[BETLAB Backup] Starting consistent UTC dump for ${DB_DATABASE} at ${TIMESTAMP}..."
mysqldump \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --user="${DB_USERNAME}" \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --hex-blob \
  --default-character-set=utf8mb4 \
  "${DB_DATABASE}" | gzip -9 > "${OUT_FILE}"

sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

# Prune backups older than retention window
find "${BACKUP_DIR}" -type f -name "${DB_DATABASE}_*.sql.gz*" -mtime "+${RETENTION_DAYS}" -delete

echo "[BETLAB Backup] Completed: ${OUT_FILE}"
