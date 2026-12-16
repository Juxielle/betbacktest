# Plan de Tests de Performance, Charge & Scalabilité — BETLAB

> **Objectif** : Garantir la réactivité de l'expérience utilisateur, la tenue en charge des validations concurrentes de tickets, le débit du moteur de backtesting asynchrone et l'efficacité des index MySQL 8 et du cache Redis.

---

## 1. Objectifs de Niveau de Service (SLA / SLO)

| Indicateur / Parcours | Cible p50 | Cible p95 | Cible p99 | Seuil d'Échec (Fail CI/Perf) |
| :--- | :---: | :---: | :---: | :---: |
| `GET /api/v1/health` | `< 15 ms` | `< 30 ms` | `< 50 ms` | `> 100 ms` |
| `GET /api/v1/matches` (catalogue paginé, filtré + cotes) | `< 60 ms` | `< 150 ms` | `< 300 ms` | `> 500 ms` |
| `GET /api/v1/bankrolls/{id}/dashboard` (KPIs + cache Redis) | `< 50 ms` | `< 120 ms` | `< 250 ms` | `> 400 ms` |
| `POST /api/v1/tickets` (transaction + lock + ledger) | `< 80 ms` | `< 200 ms` | `< 400 ms` | `> 700 ms` |
| `POST /api/v1/sync/batch` (lot de 10 opérations mobile) | `< 150 ms` | `< 350 ms` | `< 700 ms` | `> 1200 ms` |
| `POST /api/v1/backtests` (validation + enqueue job) | `< 70 ms` | `< 180 ms` | `< 300 ms` | `> 500 ms` |
| Exécution `RunBacktestJob` (1 saison / ~1 000 matchs) | `< 1.5 s` | `< 3.0 s` | `< 5.0 s` | `> 8.0 s` |
| Exécution `RunBacktestJob` (5 saisons / ~20 000 matchs) | `< 8.0 s` | `< 15.0 s` | `< 25.0 s` | `> 40.0 s` |
| Mobile : insertion ticket local Drift SQLite | `< 10 ms` | `< 25 ms` | `< 50 ms` | `> 100 ms` |
| Taux d'erreur HTTP 5xx sous charge nominale | `0 %` | `< 0.05 %` | `< 0.1 %` | `>= 0.5 %` |
| Taux de hit cache Redis (catalogue + KPIs dashboard) | `> 85 %` | `> 80 %` | `> 75 %` | `< 70 %` |

---

## 2. Scénarios de Tests de Charge (`k6`)

Les scripts de charge résident dans `tests/performance/k6/` et s'exécutent contre un environnement `staging` ou un conteneur isolé représentatif (données volumétriques générées par `PerformanceVolumeSeeder` marqué `synthetic_dev` : 50 000 matchs, 2 000 000 lignes dans `odds_snapshots`, 5 000 utilisateurs, 500 000 tickets).

### 2.1 Scénario 1 — Trafic Mixte Nominal (*Load Test*)
- **Profil** : montée progressive de `0` à `200 VUs` (Virtual Users) sur 2 min, palier soutenu de 10 min, descente sur 1 min.
- **Mix d'opérations** :
  - 45 % lecture catalogue matchs & cotes (`GET /api/v1/matches`)
  - 25 % consultation dashboard bankroll & historique (`GET /api/v1/bankrolls/{id}/analytics`)
  - 15 % validation de tickets simples/combinés (`POST /api/v1/tickets`)
  - 10 % soumission/polling de backtests (`POST/GET /api/v1/backtests`)
  - 5 % synchronisation batch mobile (`POST /api/v1/sync/batch`)
- **Critères de succès** : p95 < 200 ms sur les lectures, p95 < 350 ms sur les écritures, 0 deadlock MySQL non résolu, CPU MySQL < 75 %, mémoire PHP-FPM stable (zéro fuite mémoire).

### 2.2 Scénario 2 — Contention & Verrouillage Bankroll (*Stress Concurrency Test*)
- **Profil** : 50 VUs ciblant simultanément un petit nombre de bankrolls (`5 bankrolls` partagées en rafales) + 100 VUs sur bankrolls distinctes.
- **Objectif** :
  - Mesurer l'impact du `SELECT ... FOR UPDATE` sur le temps d'attente de verrou InnoDB (`innodb_lock_wait_timeout`).
  - Vérifier qu'**aucune** bankroll ne passe négative et qu'**aucun** écart de réconciliation ledger n'apparaît après 10 000 requêtes concurrentes.

### 2.3 Scénario 3 — Pic de Règlement Post-Match (*Spike Settlement Test*)
- **Contexte** : fin simultanée de 15 matchs de grande ligue (ex. samedi 17h00 UTC) déclenchant le règlement de **25 000 tickets** en attente.
- **Objectif** :
  - Mesurer le débit du `SettleMatchTicketsJob` avec 4 workers Redis.
  - Cible : **>= 500 tickets réglés / seconde**, délai total de règlement `< 60 s`, sans dégrader le temps de réponse p95 des APIs HTTP au-delà de `+20 %`.

### 2.4 Scénario 4 — Saturation File Backtesting (*Queue Throughput Test*)
- **Profil** : soumission simultanée de **100 jobs `RunBacktestJob`** (fenêtre 3 saisons / ~10 000 matchs chacun) sur 4 workers dédiés à la queue `backtests`.
- **Objectif** :
  - Vérifier l'isolation de la queue `backtests` (elle ne doit **jamais** bloquer la queue `critical` dédiée aux notifications, emails ou règlements).
  - Consommation mémoire par job `< 128 Mo` (usage strict de `cursor()` / `lazyById()` par lots de 500 matchs, jamais `->get()` sur 100 000 lignes).

---

## 3. Benchmarks Base de Données MySQL 8 & Prévention N+1

### 3.1 Requêtes critiques à profiler (`EXPLAIN ANALYZE`)

| Requête Critique | Index Obligatoire | Plan Attendu | Budget Max (2M lignes) |
| :--- | :--- | :--- | :---: |
| Dernier snapshot pré-match valide pour un match + marché + sélection | `idx_odds_lookup (match_id, market_type, selection_key, captured_at)` | `Index Range Scan` / `Backward Index Scan`, zéro `Full Table Scan` | `< 5 ms` |
| Chargement fenêtre temporelle backtest (`matches` + `odds_snapshots`) | `idx_matches_league_status_kickoff (league_id, status, kickoff_at)` | `Index Range Scan` ordonné sans `Using filesort` | `< 35 ms` / 1 000 matchs |
| Historique ledger paginé d'une bankroll (pagination curseur) | `idx_ledger_bankroll_created (bankroll_id, created_at, id)` | `Index Scan` (jamais `OFFSET 100000`) | `< 10 ms` |
| Vérification idempotence mobile (`client_uuid`) | `uniq_sync_user_client_uuid (user_id, client_uuid)` | `Unique Index Lookup (const)` | `< 1 ms` |

### 3.2 Assertions automatisées anti-N+1
Dans la suite de tests d'intégration (`Pest`), un helper `assertMaxQueries(int $max, callable $callback)` valide le budget SQL exact des endpoints chauds :
- `GET /api/v1/matches?per_page=50` : **<= 5 requêtes SQL** (quelles que soient les 50 lignes retournées).
- `GET /api/v1/tickets?per_page=50` (avec sélections et matchs) : **<= 5 requêtes SQL**.
- `GET /api/v1/backtests/{id}` (résumé + courbe d'équité) : **<= 4 requêtes SQL**.
- `Model::preventLazyLoading(true)` actif en `local` et `testing` afin d'interdire tout lazy-loading accidentel.

---

## 4. Stratégie Cache Redis & Tests d'Invalidation

| Clé Cache Redis | Contenu | TTL | Stratégie d'Invalidation |
| :--- | :--- | :---: | :--- |
| `catalog:sports:tree` | Arborescence sports / ligues actives | `60 min` | Tag / flush ciblé sur mise à jour référentiel |
| `matches:upcoming:{league}:{date}` | Matchs pré-match + dernières cotes | `60 s` | Invalidation à chaque ingestion `SyncOddsSnapshotsJob` |
| `bankroll:kpis:{bankroll_id}` | ROI, Yield, Drawdown, Win Rate pré-calculés | `15 min` | Invalidation événementielle sur `TicketValidated`, `TicketSettled`, `BankrollReset` |
| `backtest:summary:{id}` | Résumé d'un backtest `completed` (immuable) | `24 h` | Aucune (résultat immuable une fois terminé) |

- **Tests d'invalidation** : vérification automatisée qu'après règlement d'un ticket gagnant, `GET /api/v1/bankrolls/{id}/dashboard` renvoie les KPIs mis à jour immédiatement (zéro donnée périmée en cache).

---

## 5. Benchmarks Frontend Web & Mobile

### 5.1 Frontend Web (`web/` — Lighthouse & Profiler)
- **Core Web Vitals** (sur build production Vite) :
  - `LCP < 2.0 s`, `CLS < 0.05`, `INP < 150 ms`.
  - Bundle initial JS gzippé `< 250 Ko` (code-splitting obligatoire par route, chargement différé des composants lourds `Recharts` et éditeur de stratégie).
- **Rendu des courbes volumineuses** : courbe d'équité de 5 000 points sous-échantillonnée intelligemment (algorithme LTTB côté backend ou sélecteur de granularité) pour maintenir **60 FPS** lors du survol tooltip.

### 5.2 Application Mobile (`mobile/` — Flutter DevTools)
- **Fluidité UI** : 0 frame jank (`< 16.6 ms / frame` en 60 Hz) lors du défilement de 500 tickets en cache SQLite (`ListView.builder` paginé).
- **Performance SQLite Drift** :
  - Insertion batch de 200 matchs en cache local dans une seule transaction Drift : `< 80 ms`.
  - Calcul local de la queue de synchronisation (`100 opérations en attente`) : `< 30 ms`.
- **Empreinte batterie & réseau** : synchronisation en arrière-plan (`Workmanager`) limitée aux fenêtres de connectivité stable (`NetworkType.connected`), payloads JSON compressés `gzip`.

---

## 6. Exemple de Script `k6` (Validation & Charge Nominale)

```javascript
// tests/performance/k6/tickets-load.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 50 },
    { duration: '3m', target: 200 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.005'],
    'http_req_duration{endpoint:matches}': ['p(95)<150'],
    'http_req_duration{endpoint:create_ticket}': ['p(95)<200'],
  },
};

export default function () {
  const baseUrl = __ENV.API_BASE_URL || 'http://localhost:8000/api/v1';
  const headers = {
    Authorization: `Bearer ${__ENV.TEST_TOKEN}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const resMatches = http.get(`${baseUrl}/matches?status=scheduled&per_page=20`, {
    headers,
    tags: { endpoint: 'matches' },
  });
  check(resMatches, { 'matches status 200': (r) => r.status === 200 });

  sleep(1);
}
```
