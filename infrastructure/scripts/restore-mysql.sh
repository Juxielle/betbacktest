#!/usr/bin/env bash
set -euo pipefail

# BETLAB MySQL 8 Restore & Immutable Ledger Integrity Verification
if [[ $# -lt 1 ]]; then
  echo "Usage: $0 /path/to/betlab_TIMESTAMP.sql.gz" >&2
  exit 1
fi

ARCHIVE_FILE="$1"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_DATABASE="${DB_DATABASE:-betlab}"
DB_USERNAME="${DB_USERNAME:-betlab}"

if [[ -f "${ARCHIVE_FILE}.sha256" ]]; then
  echo "[BETLAB Restore] Verifying SHA-256 checksum..."
  sha256sum -c "${ARCHIVE_FILE}.sha256"
fi

echo "[BETLAB Restore] Restoring ${ARCHIVE_FILE} into ${DB_DATABASE}..."
gunzip -c "${ARCHIVE_FILE}" | mysql \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --user="${DB_USERNAME}" \
  --default-character-set=utf8mb4 \
  "${DB_DATABASE}"

echo "[BETLAB Restore] Running virtual bankroll ledger reconciliation check..."
DRIFT_COUNT=$(mysql --batch --skip-column-names \
  --host="${DB_HOST}" --port="${DB_PORT}" --user="${DB_USERNAME}" "${DB_DATABASE}" \
  -e "SELECT COUNT(*) FROM portfolios p LEFT JOIN (SELECT portfolio_id, COALESCE(SUM(amount), 0.00) AS ledger_sum FROM portfolio_transactions GROUP BY portfolio_id) t ON t.portfolio_id = p.id WHERE p.available_balance <> COALESCE(t.ledger_sum, 0.00);")

if [[ "${DRIFT_COUNT}" != "0" ]]; then
  echo "[BETLAB Restore] CRITICAL: Detected ${DRIFT_COUNT} portfolio(s) with ledger balance mismatch!" >&2
  exit 2
fi

echo "[BETLAB Restore] SUCCESS: Database restored and 100% of virtual portfolios reconcile with ledger."
