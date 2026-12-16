# Abonnement et Tarification — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : `Subscription`  
> **Règles liées** : `RG-002`, `RG-051` à `RG-055`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Philosophie commerciale et conformité

Le modèle économique de BETLAB est un **modèle SaaS Freemium transparent** :
- Les abonnements financent l'infrastructure de calcul (moteur de backtesting asynchrone), les licences de flux de données sportives et l'accès aux outils analytiques avancés.
- **Principe non-gambling strict (`RG-002`)** : Un paiement d'abonnement ne crédite **jamais** de capital virtuel et n'offre aucun avantage injuste dans les challenges (tous les participants d'un challenge partent avec le même capital virtuel standardisé, quel que soit leur plan).
- **Configuration dynamique en base de données (`RG-052`)** : Les plans (`plans`), tarifs, fonctionnalités booléennes et quotas numériques (`plan_features`) sont intégralement gérés en base de données via la console `Super Admin` et mis en cache Redis. Aucun tarif ni quota n'est codé en dur dans le code backend, Web ou Mobile.

---

## 2. Grille tarifaire initiale (référentiel de seed DB)

Les montants ci-dessous constituent la configuration initiale de lancement (facturation de référence en `EUR`, avec équivalence affichable/configurée par passerelle si activée) :

| Code Plan (`slug`) | Nom commercial | Tarif Mensuel | Tarif Annuel (remise ~20 %) | Période d'essai configurable | Positionnement cible |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `free` | **Gratuit** | **0,00 €** / mois | **0,00 €** / an | Aucune | Découverte, apprentissage bankroll, challenges |
| `starter` | **Starter** | **4,99 €** / mois | **47,90 €** / an (3,99 €/mois) | 7 jours (optionnel DB) | Pratiquant régulier, multi-portefeuilles, backtests standards |
| `pro` | **Pro** | **9,99 €** / mois | **95,90 €** / an (7,99 €/mois) | 7 ou 14 jours (optionnel DB) | Analyste stratège, split train/validation, comparateur, exports |
| `premium` | **Premium** | **19,99 €** / mois | **191,90 €** / an (15,99 €/mois) | 14 jours (optionnel DB) | Quantitatif / formateur, walk-forward, priorité calcul, profondeur max |

---

## 3. Matrice configurable des fonctionnalités et quotas (`plan_features`)

Chaque clé de fonctionnalité (`feature_key`) est typée (`boolean`, `integer`, `string`) et évaluée par le `FeatureGateService` côté backend.

| `feature_key` | Type | `free` | `starter` | `pro` | `premium` | Description |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `max_portfolios` | `integer` | `1` | `3` | `10` | `100` *(illimité fair-use)* | Nombre maximal de portefeuilles actifs personnels (hors challenges) |
| `max_monthly_tickets` | `integer` | `50` | `250` | `2000` | `-1` *(illimité)* | Nombre de tickets validés par mois calendaire UTC |
| `advanced_staking_methods` | `boolean` | `false` | `true` | `true` | `true` | Débloque `fractional_kelly` et `custom` |
| `max_strategies` | `integer` | `2` | `10` | `50` | `500` *(illimité fair-use)* | Nombre maximal de stratégies actives |
| `max_conditions_per_strategy` | `integer` | `5` | `15` | `30` | `60` | Nombre maximal de conditions dans une stratégie |
| `max_monthly_backtests` | `integer` | `5` | `30` | `150` | `1000` | Quota mensuel de runs de backtesting |
| `backtest_history_months` | `integer` | `6` | `24` | `60` | `120` | Profondeur historique maximale interrogeable (en mois) |
| `backtest_queue_priority` | `string` | `low` | `normal` | `high` | `priority` | File Redis attribuée (`backtests_low` .. `backtests_priority`) |
| `train_validation_split` | `boolean` | `false` | `false` | `true` | `true` | Split chronologique *in-sample* / *out-of-sample* |
| `walk_forward_testing` | `boolean` | `false` | `false` | `false` | `true` | Validation glissante multi-fenêtres *walk-forward* |
| `strategy_comparison` | `boolean` | `false` | `false` | `true` | `true` | Comparaison côte à côte de 2 à 5 stratégies |
| `export_csv` | `boolean` | `false` | `true` | `true` | `true` | Export CSV des tickets, ledger et résultats de backtest |
| `export_pdf` | `boolean` | `false` | `false` | `true` | `true` | Export rapport analytique PDF horodaté |
| `offline_mobile_sync` | `boolean` | `true` | `true` | `true` | `true` | Accès mode hors ligne Flutter + synchronisation |
| `challenges_participation` | `boolean` | `true` | `true` | `true` | `true` | Participation illimitée aux challenges officiels |

> **Convention** : La valeur `-1` sur un quota `integer` signifie « illimité sans plafond métier » (tout en restant protégé par le *rate limiting* infrastructure).

---

## 4. Cycle de vie d'un abonnement

```mermaid
stateDiagram-v2
    [*] --> free_active : "Inscription (plan free)"
    free_active --> trialing : "Activation essai configuré"
    free_active --> active : "Paiement checkout confirmé"
    trialing --> active : "Paiement fin d'essai réussi"
    trialing --> canceled : "Annulation pendant essai"
    active --> active : "Renouvellement / Upgrade prorata"
    active --> past_due : "Échec prélèvement (webhook)"
    past_due --> active : "Régularisation dans période de grâce"
    past_due --> unpaid_downgraded : "Fin période de grâce (ex. 7j)"
    active --> cancel_scheduled : "Annulation demandée (fin de période)"
    cancel_scheduled --> active : "Réactivation avant échéance"
    cancel_scheduled --> canceled : "Atteinte current_period_end"
    canceled --> free_active : "Rétrogradation automatique vers free"
    unpaid_downgraded --> free_active : "Rétrogradation automatique vers free"
```

---

## 5. Règles de gestion commerciale détaillées

### 5.1 Facturation mensuelle et annuelle
- Chaque plan payant supporte deux cycles (`billing_interval` : `monthly`, `yearly`), chacun relié à un `provider_price_id` distinct côté PSP.
- Le passage de `monthly` à `yearly` sur le même plan ou un plan supérieur est traité comme un **upgrade** avec calcul au prorata de la période non consommée.

### 5.2 Périodes d'essai (Trials)
- Configurables par plan (`trial_days` en base de données).
- **Règle anti-abus** : Un utilisateur ne peut bénéficier d'une période d'essai gratuite qu'**une seule fois par compte** (suivi via `has_used_trial = true` sur `users`), quelle que soit la série d'upgrades/annulations ultérieures.
- 48 heures avant la fin d'un essai, une notification email et in-app informe clairement l'utilisateur de la date et du montant du premier prélèvement ou de la possibilité d'annuler en 1 clic.

### 5.3 Coupons et codes promotionnels (`coupons`)
Les coupons sont gérés par le `Super Admin` en base de données et synchronisés avec le PSP si nécessaire :
- **Types** : Pourcentage (`percent_off`, ex. `25.00%`) ou montant fixe (`amount_off`, ex. `5.00 EUR`).
- **Durées** : `once` (première facture), `repeating` (N mois), `forever`.
- **Contraintes** : Date d'expiration UTC (`expires_at`), nombre maximal d'utilisations globales (`max_redemptions`), plans éligibles (`applicable_plan_ids`), 1 utilisation par utilisateur.

### 5.4 Upgrades, Downgrades et Prorata
- **Upgrade immédiat** (ex. `starter` → `pro` en milieu de mois) :
  - Effet immédiat sur les fonctionnalités et quotas dès confirmation du paiement proratisé.
  - Le crédit restant de la période courante est déduit automatiquement de la facture d'upgrade (prorata calculé au jour ou à la seconde par le PSP).
- **Downgrade programmé** (ex. `pro` → `starter` ou `free`) :
  - Prend effet à la fin de la période déjà payée (`current_period_end`) afin de ne pas léser l'utilisateur.
  - À la date effective du downgrade, si l'utilisateur possède plus de ressources que le nouveau quota (ex. 8 portefeuilles alors que `starter` en autorise 3), **aucune donnée n'est détruite** (`RG-054`) : l'utilisateur est invité à choisir les ressources actives ; les autres passent en lecture seule jusqu'à mise en conformité ou nouvel upgrade.

### 5.5 Échecs de paiement (`past_due`) et période de grâce
1. Lorsqu'un renouvellement échoue (`invoice.payment_failed`), l'abonnement passe au statut `past_due`.
2. Une **période de grâce** configurable (par défaut **7 jours**) est déclenchée :
   - L'utilisateur conserve l'accès à ses fonctionnalités pour éviter une coupure brutale due à une carte expirée.
   - Le PSP exécute des tentatives de relance automatiques (*Smart Retries* à J+1, J+3, J+5).
   - BETLAB envoie des notifications in-app et email avec lien sécurisé de mise à jour du moyen de paiement.
3. Si le paiement n'est toujours pas honoré à l'issue de la période de grâce, l'abonnement est clôturé et l'utilisateur repasse automatiquement sur le plan `free`.

### 5.6 Facturation (`invoices`)
- Chaque paiement réussi génère un enregistrement `invoices` (numéro séquentiel unique, ex. `BL-2026-000142`, montant HT, TVA applicable selon pays si assujetti, montant TTC, devise de facturation, URL/PDF téléchargeable).
- Toute facture porte obligatoirement la mention : *« Abonnement logiciel SaaS BETLAB — Outil d'analyse statistique et de simulation sportive virtuelle (sans argent de pari). »*

---

## 6. Architecture agnostique de paiement (`PaymentGatewayInterface`)

Afin de servir à la fois la clientèle internationale (Europe, Amérique du Nord) et la clientèle africaine (notamment le **Gabon et la zone CEMAC / XAF**), la couche paiement est strictement découplée derrière un contrat unique `PaymentGatewayInterface`.

### 6.1 Contrat d'interface

| Méthode | Rôle |
| :--- | :--- |
| `createCheckoutSession(User $user, Plan $plan, string $interval, ?Coupon $coupon): CheckoutSessionDTO` | Initialise un paiement hébergé sécurisé (aucune donnée de carte bancaire ne transite sur nos serveurs — conformité PCI-DSS SAQ-A). |
| `createCustomerPortalSession(User $user): string` | Retourne l'URL du portail self-service (changement carte, factures). |
| `changePlan(Subscription $sub, Plan $plan, string $interval, bool $prorate): SubscriptionDTO` | Exécute un upgrade immédiat ou downgrade fin de période. |
| `cancelSubscription(Subscription $sub, bool $atPeriodEnd): SubscriptionDTO` | Programme ou applique l'annulation. |
| `verifyAndParseWebhook(Request $request): WebhookEventDTO` | Vérifie la signature cryptographique et normalise l'événement PSP. |

### 6.2 Analyse des PSP : International et Gabon / Zone CEMAC

| Passerelle | Couverture géographique | Moyens de paiement | Abonnements récurrents natifs | Recommandation BETLAB |
| :--- | :--- | :--- | :---: | :--- |
| **Stripe** | International (Europe, US, cartes Visa/Mastercard internationales) | Cartes bancaires, Apple Pay, Google Pay, SEPA | ✅ Natif (Prorata, Smart Retries, Billing Portal) | **Passerelle principale V1** pour l'international (`EUR`, `USD`) et les détenteurs de cartes internationales en Afrique. |
| **Flutterwave / CinetPay** | Afrique francophone & zone CEMAC (Gabon, Cameroun, Congo, Côte d'Ivoire, Sénégal...) | Airtel Money, Moov Money (Gabon), MTN MoMo, Orange Money, cartes locales | ⚠️ Partiel (Mobile Money souvent par renouvellement initié / tokenisation limitée) | **Connecteur V2 prioritaire** pour la facturation locale en `XAF` via Mobile Money (facturation prépayée mensuelle/annuelle avec relance push/SMS avant échéance). |
| **SingPay / PayDunya** | Gabon (SingPay) / Afrique de l'Ouest | Airtel Money Gabon, Moov Money Gabon | ❌ Paiement à l'acte (renouvellement géré par scheduler BETLAB) | Alternative locale gabonaise pluggable sur `PaymentGatewayInterface` pour achats de pass mensuels/annuels SaaS sans prélèvement automatique. |
| **In-App Purchases (Apple/Google)** | Mobile iOS / Android | App Store / Google Play Billing | ✅ Natif (commission 15–30 %) | À prévoir si l'achat d'abonnement est proposé directement dans les builds App Store / Play Store (en V1 : gestion d'abonnement possible sur le Web pour limiter la complexité tout en respectant les règles store). |

> **Point clé d'ingénierie sur Mobile Money (Gabon / XAF)** : Contrairement aux cartes bancaires Stripe, le Mobile Money (Airtel Money / Moov Money) requiert généralement une confirmation USSD/PIN par l'utilisateur à chaque échéance. Le modèle `subscriptions` prévoit donc un attribut `renewal_mode` (`auto_recurring` vs `manual_renewal_pass`) permettant de gérer proprement les deux paradigmes sans dette technique.
