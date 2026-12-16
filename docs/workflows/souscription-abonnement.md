# Workflow — Souscription, Changement & Renouvellement d'Abonnement SaaS

> **Identifiant** : `WF-002` | **Domaine** : Subscriptions & Billing  
> **Objectif** : Orchestrer le passage d'un utilisateur vers un palier payant (`starter`, `pro`, `premium`) via `PaymentGatewayInterface`, garantir l'activation exclusivement sur webhook signé et idempotent, générer la facture SaaS et gérer les évolutions (`upgrade`, `downgrade`, `past_due`, `cancel`).

---

## 1. Acteurs et préconditions

| Élément | Détail |
| :--- | :--- |
| **Acteurs** | Utilisateur authentifié (`user` avec e-mail vérifié), Passerelle de paiement externe (Stripe / Flutterwave / Mobile Money via `PaymentGatewayInterface`), API Laravel |
| **Préconditions** | Plan cible actif dans `plans` ; `Idempotency-Key` fourni sur `POST /api/v1/subscriptions` ; aucune donnée bancaire traitée par le backend BETLAB (zéro PCI). |

---

## 2. Diagramme de séquence

```mermaid
sequenceDiagram
    actor User as Utilisateur (Web / Flutter)
    participant API as API Laravel (/api/v1)
    participant DB as Base de donnees
    participant GW as PaymentGatewayInterface (Stripe / Mobile Money)
    participant Mail as Notifications & Factures

    User->>API: GET /api/v1/plans
    API-->>User: 200 OK (plans + plan_features depuis la BDD)

    opt Code promotionnel saisi
        User->>API: POST /api/v1/coupons/validate (code, plan_id)
        API->>DB: Verification validite, dates, max_redemptions
        API-->>User: 200 OK (montant remis en DECIMAL(15,2))
    end

    User->>API: POST /api/v1/subscriptions (plan_id, billing_cycle, coupon_code?) [Idempotency-Key]
    API->>DB: Verification idempotence + creation subscription (status=incomplete)
    API->>GW: createCheckoutSession(user, plan, coupon, return_urls)
    GW-->>API: checkout_url / client_secret + provider_session_id
    API-->>User: 201 Created { data: { subscription_id, checkout_url, status: "incomplete" } }

    User->>GW: Paiement securise sur interface hebergee (hors serveurs BETLAB)
    GW-->>User: Redirection succes vers frontend (etat "En attente de confirmation")

    Note over GW,API: Confirmation asynchrone autoritative (Server-to-Server)
    GW->>API: POST /api/v1/webhooks/payments/{provider} (HMAC Signature + raw payload)
    API->>API: Verification HMAC-SHA256 + Anti-replay (+/-300s)
    API->>DB: INSERT payment_webhook_events (UNIQUE provider_event_id)
    API->>DB: BEGIN TRANSACTION
    API->>DB: UPDATE subscriptions SET status="active", current_period_start, current_period_end
    API->>DB: INSERT invoices (status="paid", amount="29.00", pdf_path)
    API->>DB: INSERT audit_logs (action="subscription.activated")
    API->>DB: COMMIT TRANSACTION
    API->>API: Invalidation cache Redis des features/quotas de l'utilisateur
    API->>Mail: Dispatch facture PDF + notification in-app
    API-->>GW: 200 OK { received: true }
```

---

## 3. Déroulement étape par étape

### 3.1 Souscription initiale
1. **Consultation des offres** : Le client affiche `GET /api/v1/plans` (données dynamiques `plans` + `plan_features`).
2. **Validation de coupon (optionnel)** : `POST /api/v1/coupons/validate` vérifie la validité temporelle, le plafond d'utilisation et l'éligibilité du plan, puis renvoie le calcul exact en `DECIMAL(15,2)`.
3. **Initialisation idempotente** : `POST /api/v1/subscriptions` avec `Idempotency-Key` vérifie qu'aucun abonnement payant actif n'existe déjà, enregistre une intention `status = incomplete` et invoque `PaymentGatewayInterface::createCheckoutSession()`.
4. **Paiement délégué** : L'utilisateur finalise le paiement sur la page hébergée ou le SDK de la passerelle (carte bancaire ou Mobile Money). **Le frontend ne déclenche jamais l'activation lui-même.**
5. **Activation par Webhook signé** :
   - `POST /api/v1/webhooks/payments/{provider}` vérifie la signature HMAC sur le corps brut et l'horodatage.
   - Déduplication stricte via `payment_webhook_events.provider_event_id` (unique).
   - Transition de l'abonnement vers `active`, enregistrement des bornes `current_period_start` / `current_period_end`, création de la facture dans `invoices`, invalidation immédiate du cache Redis de permissions/quotas et envoi de la facture PDF.

### 3.2 Upgrade, Downgrade et Résiliation
- **Upgrade (`POST /api/v1/subscriptions/change-plan`)** : Application immédiate avec calcul de prorata délégué à la passerelle ; dès réception du webhook de paiement proratisé, les nouveaux quotas (`plan_features`) sont débloqués.
- **Downgrade (`POST /api/v1/subscriptions/change-plan`)** : Programmé pour la fin de la période payée (`scheduled_plan_id`). Si l'utilisateur possède plus de portefeuilles ou stratégies actifs que le plan cible, un avertissement explicite est retourné (`SUBSCRIPTION_DOWNGRADE_QUOTA_CONFLICT` ou passage des ressources excédentaires en lecture seule à l'échéance — aucune donnée n'est supprimée).
- **Résiliation (`POST /api/v1/subscriptions/cancel`)** : Positionne `cancel_at_period_end = true`. L'accès payant est conservé jusqu'à `current_period_end`, puis bascule automatiquement sur le plan `free`.

---

## 4. Gestion des échecs de paiement (`past_due`) et cas limites

| Scénario | Comportement système |
| :--- | :--- |
| **Échec de renouvellement automatique** | Webhook `invoice.payment_failed` -> statut passe à `past_due`, démarrage d'une **période de grâce de 5 jours**, relances automatiques J+1, J+3, J+5 par e-mail et bannière in-app. |
| **Expiration de la période de grâce sans régularisation** | Statut passe à `expired`, bascule automatique vers les quotas du plan `free` ; les ressources existantes au-delà des limites `free` restent consultables en lecture seule. |
| **Webhook rejoué plusieurs fois par la passerelle** | Détecté par `UNIQUE(provider, provider_event_id)` -> retour `200 OK` immédiat sans double facture ni double écriture. |
| **Signature HMAC invalide** | Rejet immédiat `401 SUBSCRIPTION_WEBHOOK_INVALID_SIGNATURE` + alerte sécurité dans `audit_logs`. |
| **Utilisateur clique « Payer » deux fois** | Protégé par `Idempotency-Key` (retourne la même session checkout existante). |

---

## 5. Invariants

- Aucun accès à une fonctionnalité payante n'est accordé sur simple redirection navigateur ; seul un webhook signé vérifié (ou une action admin tracée dans `audit_logs`) peut passer un abonnement à `active`.
- Tous les montants de facturation utilisent `DECIMAL(15,2)` et les horodatages sont en UTC ISO-8601.
