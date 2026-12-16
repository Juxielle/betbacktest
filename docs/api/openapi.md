# Stratégie OpenAPI 3.1 & Documentation Interactive — BETLAB

> **Périmètre** : Gouvernance de la spécification **OpenAPI 3.1** de l'API `/api/v1/`, outillage Laravel recommandé, standards d'annotations/DTO, validation automatisée dans la CI/CD et squelette canonique OpenAPI 3.1.

---

## 1. Choix d'outillage Laravel

BETLAB recommande **Dedoc Scramble** (`dedoc/scramble`) comme générateur principal OpenAPI 3.1 (avec compatibilité d'export vers `darkaonline/l5-swagger` si des annotations PHP8 OpenAPI explicites sont préférées par l'équipe).

| Critère | `dedoc/scramble` (Recommandé) | `darkaonline/l5-swagger` (Alternative) |
| :--- | :--- | :--- |
| **Génération** | Analyse statique des `FormRequest`, `JsonResource` et contrôleurs | Annotations PHP 8 `#[OA\Get(...)]` manuelles |
| **Risque de dérive code ↔ doc** | Très faible (source de vérité = code typé) | Moyen si annotations oubliées |
| **Support OpenAPI 3.1** | Natif | Via `swagger-php` v4+ |
| **Export JSON/YAML CI** | `php artisan scramble:export --path=docs/api/openapi.json` | `php artisan l5-swagger:generate` |
| **UI interactive** | Stoplight Elements / Scalar (protégée en staging/dev) | Swagger UI |

> **RG-OAPI-001 (Accès à l'UI OpenAPI en production)** : L'interface interactive `/docs/api` est **désactivée publiquement en production** ou strictement protégée derrière l'authentification `admin` / `super_admin` + liste blanche IP/VPN.

---

## 2. Standards de typage, DTO et annotations

Pour garantir une génération OpenAPI 3.1 fiable et permettre la génération automatique des clients TypeScript (React) et Dart (Flutter) :

1. **FormRequests stricts** : Toute route `POST`/`PUT`/`PATCH` doit utiliser une classe `FormRequest` dédiée avec règles explicites (`uuid`, `numeric`/`regex:/^\d+\.\d{2}$/`, `in:...`).
2. **API Resources typées** : Chaque endpoint retourne une `JsonResource` ou `ResourceCollection` enveloppée dans le format canonique `{ data, links?, meta }`.
3. **Schémas réutilisables (`components/schemas`)** :
   - `DecimalAmount` : `type: string`, `pattern: "^-?\\d+\\.\\d{2}$"`, exemple `"1000.00"`.
   - `DecimalOdds` : `type: string`, `pattern: "^\\d+\\.\\d{4}$"`, exemple `"1.8500"`.
   - `UtcTimestamp` : `type: string`, `format: date-time`, exemple `"2026-05-14T19:00:00Z"`.
   - `DataOrigin` : `enum: ["live_provider", "verified_historical", "synthetic_dev", "manual_admin"]`.
   - `ErrorEnvelope` : schéma unique pour toutes les réponses `4xx` / `5xx`.
4. **En-têtes globaux (`components/parameters`)** : `IdempotencyKeyHeader`, `DeviceUuidHeader`, `AcceptLanguageHeader`.

---

## 3. Gouvernance CI/CD et validation de contrat

Chaque Pull Request modifiant un contrôleur, une `FormRequest` ou une `JsonResource` exécute le pipeline suivant :

```mermaid
flowchart LR
    A["Push / Pull Request"] --> B["Export OpenAPI 3.1 (openapi.json)"]
    B --> C["Lint Spectral / Redocly (regles BETLAB)"]
    C --> D["oasdiff (detection breaking changes sur /api/v1/)"]
    D --> E["Tests Contractuels Pest + OpenAPI Validator"]
    E --> F["Generation types TS (React) & clients Dart (Flutter)"]
```

- **Blocage CI** :
  - Tout *breaking change* sur `/api/v1/` détecté par `oasdiff` échoue le build (impose rétrocompatibilité ou passage à `/api/v2/`).
  - Toute propriété monétaire ou cote déclarée en `type: number` (`format: float` ou `double`) est rejetée par une règle Spectral personnalisée (`betlab-no-float-money`).
  - Tout endpoint critique (`tickets/{id}/validate`, `portfolios`, `backtests`, `subscriptions`, `sync`) sans paramètre obligatoire `Idempotency-Key` échoue le lint.

---

## 4. Squelette canonique OpenAPI 3.1 (`openapi.yaml`)

```yaml
openapi: 3.1.0
info:
  title: BETLAB SaaS API
  version: 1.0.0
  summary: Plateforme SaaS de backtesting quantitatif et simulation virtuelle de paris sportifs (Zéro argent réel).
  description: |
    API REST versionnée `/api/v1/` pour le Web SPA React et l'application mobile Flutter Offline-First.
    Tous les montants sont strictement virtuels (`DECIMAL(15,2)` sérialisé en chaîne exacte) et toutes les dates sont en UTC ISO-8601.
  contact:
    name: Architecture BETLAB
    email: engineering@betlab.app

servers:
  - url: https://api.betlab.app/api/v1
    description: Production
  - url: https://staging-api.betlab.app/api/v1
    description: Staging

tags:
  - name: Auth
    description: Authentification dual-mode Sanctum (Web SPA Cookie + Mobile Bearer)
  - name: Sports & Odds
    description: Catalogue sportif, matchs, statistiques et snapshots de cotes
  - name: Bankroll
    description: Portefeuilles virtuels, ledger immuable et calculateur de staking
  - name: Simulation
    description: Création, validation pré-match, règlement et analytics de tickets virtuels
  - name: Strategies & Backtesting
    description: Stratégies déclaratives JSON et moteur de backtesting Walk-Forward
  - name: Sync
    description: Synchronisation mobile Offline-First (batch push + delta pull)
  - name: Subscriptions
    description: Plans SaaS, quotas, facturation et webhooks signés
  - name: Admin
    description: Administration back-office auditée (admin / super_admin)

components:
  securitySchemes:
    sanctumCookieAuth:
      type: apiKey
      in: cookie
      name: betlab_session
      description: Session stateful Sanctum HttpOnly + en-tête X-XSRF-TOKEN (Web React SPA).
    sanctumBearerAuth:
      type: http
      scheme: bearer
      bearerFormat: SanctumPAT
      description: Personal Access Token Sanctum lié à user_devices.device_uuid (Mobile Flutter & API).

  parameters:
    IdempotencyKeyHeader:
      name: Idempotency-Key
      in: header
      required: true
      description: UUID v4 garantissant l'exécution unique des mutations critiques.
      schema:
        type: string
        format: uuid
    DeviceUuidHeader:
      name: X-Device-UUID
      in: header
      required: true
      description: Identifiant unique de l'appareil mobile enregistré dans user_devices.
      schema:
        type: string
        format: uuid
    AcceptLanguageHeader:
      name: Accept-Language
      in: header
      required: false
      schema:
        type: string
        enum: [fr, en]
        default: fr

  schemas:
    DecimalAmount:
      type: string
      pattern: "^-?\\d+\\.\\d{2}$"
      examples: ["1000.00", "-25.50"]
    DecimalOdds:
      type: string
      pattern: "^\\d+\\.\\d{4}$"
      examples: ["1.8500", "3.0525"]
    UtcTimestamp:
      type: string
      format: date-time
      examples: ["2026-05-14T19:00:00Z"]
    DataOrigin:
      type: string
      enum:
        - live_provider
        - verified_historical
        - synthetic_dev
        - manual_admin
    ResponseMeta:
      type: object
      required: [request_id, timestamp]
      properties:
        request_id:
          type: string
        timestamp:
          $ref: "#/components/schemas/UtcTimestamp"
    ErrorEnvelope:
      type: object
      required: [error]
      properties:
        error:
          type: object
          required: [code, message, request_id]
          properties:
            code:
              type: string
              examples: ["INSUFFICIENT_BALANCE"]
            message:
              type: string
            details:
              type: object
              additionalProperties: true
            request_id:
              type: string

paths:
  /tickets/{id}/validate:
    post:
      tags: [Simulation]
      summary: Valider définitivement un ticket virtuel pré-match
      operationId: validateVirtualTicket
      security:
        - sanctumCookieAuth: []
        - sanctumBearerAuth: []
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - $ref: "#/components/parameters/IdempotencyKeyHeader"
        - $ref: "#/components/parameters/AcceptLanguageHeader"
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [accept_odds_movement]
              properties:
                accept_odds_movement:
                  type: boolean
                client_expected_total_odds:
                  $ref: "#/components/schemas/DecimalOdds"
      responses:
        "200":
          description: Ticket validé, cotes verrouillées et mise bloquée en ledger.
          content:
            application/json:
              schema:
                type: object
                required: [data, meta]
                properties:
                  data:
                    type: object
                    properties:
                      id:
                        type: string
                        format: uuid
                      status:
                        type: string
                        enum: [open]
                      stake:
                        $ref: "#/components/schemas/DecimalAmount"
                      total_odds:
                        $ref: "#/components/schemas/DecimalOdds"
                      potential_payout:
                        $ref: "#/components/schemas/DecimalAmount"
                      validated_at:
                        $ref: "#/components/schemas/UtcTimestamp"
                  meta:
                    $ref: "#/components/schemas/ResponseMeta"
        "409":
          description: Conflit métier (match commencé, cotes modifiées ou conflit d'idempotence).
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorEnvelope"
        "422":
          description: Solde virtuel insuffisant ou erreur de validation.
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorEnvelope"
```

---

## 5. Références croisées

- [Conventions API REST](./conventions-api.md)
- [Catalogue exhaustif des endpoints](./endpoints.md)
- [Catalogue des erreurs API](./erreurs-api.md)
