# Gestion de Bankroll Virtuelle — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : `Bankroll`  
> **Règles liées** : `RG-001`, `RG-008` à `RG-010`, `RG-013` à `RG-022`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Objectif et principes fondamentaux

Le module de gestion de bankroll constitue le cœur pédagogique et comptable de BETLAB. Il reproduit la rigueur d'un grand livre bancaire en **environnement 100 % virtuel** afin d'enseigner la discipline de gestion du capital (*money management*).

Principes non négociables :
1. **Multi-portefeuilles** : Un utilisateur peut créer plusieurs portefeuilles indépendants (dans la limite du quota `max_portfolios` de son plan), par exemple un portefeuille « Football Ligue 1 — Mise Fixe » en `EUR`, un portefeuille « Test Kelly — Premier League » en `USD` et un portefeuille « Entraînement Libre » en `XAF`.
2. **Devise d'affichage isolée sans FX implicite (`RG-009`)** : Chaque portefeuille choisit sa devise à la création (`EUR`, `XAF`, `USD`). Elle devient **immuable**. Aucune conversion de change automatique n'est jamais appliquée entre portefeuilles.
3. **Précision décimale absolue (`RG-008`)** : Tous les soldes, mises, gains et écritures sont stockés en `DECIMAL(15,2)`. Tous les taux, pourcentages et cotes sont stockés en `DECIMAL(10,4)`.
4. **Portefeuilles de challenges isolés** : Les portefeuilles créés lors de l'inscription à un challenge (`is_challenge_portfolio = true`) ne comptent pas dans le quota `max_portfolios` et suivent des règles verrouillées par le challenge.

---

## 2. États d'un portefeuille et soldes

Chaque portefeuille (`portfolios`) maintient les grandeurs suivantes (toutes recalculables exactement depuis le ledger) :

| Attribut | Type SQL | Définition |
| :--- | :--- | :--- |
| `initial_capital` | `DECIMAL(15,2)` | Capital virtuel initial inscrit à la création (`> 0.00`). Immuable. |
| `available_balance` | `DECIMAL(15,2)` | Solde virtuel librement mobilisable pour de nouveaux tickets. Toujours `>= 0.00`. |
| `locked_balance` | `DECIMAL(15,2)` | Somme des mises actuellement engagées sur des tickets `pending`. Toujours `>= 0.00`. |
| `total_equity` | Calculé (`DECIMAL(15,2)`) | `available_balance + locked_balance` (capital virtuel total incluant les engagements en cours). |
| `currency` | `VARCHAR(3)` | `EUR`, `XAF` ou `USD` (immuable). |
| `status` | `ENUM` | `active`, `archived`, `read_only_over_quota`, `frozen` (si anomalie réconciliation). |

---

## 3. Les 6 méthodes de mise (Staking Methods)

Chaque portefeuille possède une méthode de mise par défaut (`staking_method`) et un objet de configuration validé (`staking_config`), également réutilisable par le moteur de backtesting.

Notations mathématiques utilisées ci-dessous :
- $B_0$ : `initial_capital` (capital initial virtuel)
- $B_t$ : `available_balance` au moment du calcul (ou `total_equity` si configuré sur capital courant)
- $o$ : cote décimale du pari (`DECIMAL(10,4)`, $o > 1.0000$)
- $p$ : probabilité estimée de succès ($0 < p < 1$)
- $S_{\min}, S_{\max}$ : bornes optionnelles de mise minimale/maximale configurées sur le portefeuille
- $\text{clamp}(x, a, b) = \min(\max(x, a), b)$

### 3.1 Tableau synthétique des 6 méthodes

| Méthode (`staking_method`) | Formule brute $S_{\text{brut}}$ | Paramètres clés | Comportement face aux séries |
| :--- | :--- | :--- | :--- |
| **`fixed`** | $S = M$ | `fixed_amount` ($M > 0$) | Mise constante identique en valeur absolue à chaque pari. |
| **`flat`** | $S = u \times U_{\text{base}}$ | `unit_value` ($U_{\text{base}}$), `units` ($u \ge 1$, défaut `1`) | Mise par « unités » constantes (standard analytique : 1 unité = ex. 1 % de $B_0$ figé). |
| **`percentage`** | $S = B_t \times \frac{r}{100}$ | `percentage` ($r \in ]0, 100]$, recommandé `1` à `5`) | S'adapte dynamiquement au solde courant $B_t$ (croît après gains, décroît après pertes pour éviter la ruine). |
| **`proportional`** | $S = \frac{G_{\text{cible}}}{o - 1}$ ou $S = \frac{B_t \times \frac{r}{100}}{o - 1}$ | `target_profit_mode` (`fixed_profit` ou `pct_bankroll`), `target_value` | Ajuste la mise inversement à la cote pour viser un **profit net identique** quel que soit le niveau de cote (*To-Win Staking*). |
| **`fractional_kelly`** | $S = B_t \times f \times \max\left(0, \frac{p \cdot o - 1}{o - 1}\right)$ | `kelly_fraction` ($f \in ]0, 0.50]$, défaut `0.25`), `max_bankroll_pct` (plafond sécurité, défaut `10%`), `estimated_probability` ($p$) | Optimise le taux de croissance géométrique sous contrainte de variance réduite. Si $p \cdot o \le 1$, mise = `0.00`. |
| **`custom`** | Saisie manuelle utilisateur bornée | `min_stake`, `max_stake`, `max_bankroll_pct` | L'utilisateur saisit librement sa mise sur chaque ticket, contrôlée par les garde-fous de bankroll. |

### 3.2 Bornage final et arrondi (`ROUND_HALF_UP`)

Pour toute méthode automatique, la mise effective finale $S_{\text{final}}$ est :

1. Plafonnée par le plafond en % de bankroll si défini : $S_{\text{cap}} = B_t \times \frac{\text{max\_bankroll\_pct}}{100}$.
2. Bornée par les limites du portefeuille et par le solde disponible :
   $$S_{\text{final}} = \text{round}_2\left(\min\left(B_t,\; S_{\text{cap}},\; \text{clamp}(S_{\text{brut}}, S_{\min}, S_{\max})\right)\right)$$
3. Cas particulier **Kelly (`fractional_kelly`)** : si $S_{\text{brut}} = 0.00$ (absence de *value* mathématique), on ne relève **jamais** la mise à $S_{\min}$ : le pari n'est simplement pas pris ($S_{\text{final}} = 0.00$).
4. Cas particulier **solde insuffisant** : si $B_t < S_{\min}$ (ou $B_t = 0.00$), le ticket ne peut pas être placé (en backtest, le pari est marqué `skipped_insufficient_balance`).

### 3.3 Exemples chiffrés comparatifs

Hypothèses communes : $B_0 = 1\,000.00\text{ EUR}$, solde disponible courant $B_t = 1\,200.00\text{ EUR}$, cote $o = 2.2000$, probabilité estimée $p = 0.5200$, plafond sécurité `max_bankroll_pct = 10%` ($120.00\text{ EUR}$).

| Méthode | Paramétrage | Calcul détaillé | Mise finale $S_{\text{final}}$ |
| :--- | :--- | :--- | :---: |
| **`fixed`** | `fixed_amount = 25.00` | $25.00$ | **25.00 EUR** |
| **`flat`** | `unit_value = 10.00`, `units = 2` | $2 \times 10.00 = 20.00$ | **20.00 EUR** |
| **`percentage`** | `percentage = 2.50%` | $1\,200.00 \times 0.025 = 30.00$ | **30.00 EUR** |
| **`proportional`** | `target_profit = 24.00 EUR` | $\frac{24.00}{2.2000 - 1} = \frac{24.00}{1.2000} = 20.00$ | **20.00 EUR** |
| **`fractional_kelly`** | `kelly_fraction = 0.25` (Quarter Kelly) | $K^* = \frac{0.52 \times 2.20 - 1}{2.20 - 1} = \frac{0.144}{1.20} = 0.1200$ ; $S = 1\,200.00 \times 0.25 \times 0.1200 = 36.00$ | **36.00 EUR** |
| **`fractional_kelly`** *(sans value)* | $p = 0.4000$, $o = 2.2000$ | $p \cdot o = 0.88 \le 1 \implies K^* = 0$ | **0.00 EUR** *(pas de pari)* |

---

## 4. Grand Livre Immuable (`portfolio_transactions`)

### 4.1 Règles comptables strictes (`RG-013` à `RG-017`)

Le grand livre est la **source unique de vérité financière virtuelle**. Toute écriture enregistre systématiquement :
- `id` (UUID)
- `portfolio_id` (UUID)
- `type` (Enum strict)
- `amount` (`DECIMAL(15,2)` — signé : positif pour un crédit au solde disponible, négatif pour un débit ; `0.00` pour une constatation comptable pure comme `virtual_loss` qui libère `locked_balance` sans créditer `available_balance`)
- `locked_delta` (`DECIMAL(15,2)` — variation signée de `locked_balance`)
- `balance_before` (`DECIMAL(15,2)`) et `balance_after` (`DECIMAL(15,2)`)
- `reference_type` / `reference_id` (ex. `ticket`, `ticket_settlement`, `admin_action`)
- `idempotency_key` (unique par portefeuille pour empêcher toute écriture en double)
- `metadata` (JSON : motif admin, numéro de règlement, etc.)
- `created_at` (`TIMESTAMP UTC`, immuable)

### 4.2 Matrice d'impact des 7 types de transactions

| `type` | Déclencheur métier | Impact `available_balance` (`amount`) | Impact `locked_balance` (`locked_delta`) | Impact `total_equity` |
| :--- | :--- | :---: | :---: | :---: |
| **`initial_capital`** | Création du portefeuille | `+B_0` | `0.00` | `+B_0` |
| **`stake_lock`** | Validation d'un ticket de mise $S$ | `-S` | `+S` | `0.00` |
| **`stake_release`** | Annulation d'un ticket avant coup d'envoi | `+S` | `-S` | `0.00` |
| **`virtual_win`** | Règlement d'un ticket gagnant (payout $P = S \times O_{\text{eff}}$) | `+P` | `-S` | `+(P - S)` |
| **`virtual_loss`** | Règlement d'un ticket perdant | `0.00` | `-S` | `-S` |
| **`virtual_refund`** | Règlement d'un ticket remboursé (`void` total) | `+S` | `-S` | `0.00` |
| **`admin_adjustment`** | Re-règlement audité ou correction comptable exceptionnelle | `±Δ` | `±Δ_lock` | `±(Δ + Δ_lock)` |

> **Remarque comptable importante** : La distinction entre `available_balance` et `locked_balance` garantit une traçabilité parfaite. Lorsqu'un ticket de `50.00 EUR` est validé, `available_balance` diminue de `50.00` et `locked_balance` augmente de `50.00`. S'il perd (`virtual_loss`), `locked_balance` revient à `0.00` et `available_balance` reste inchangé (`amount = 0.00`, `locked_delta = -50.00`). S'il gagne à la cote `2.1000` (`virtual_win`), `locked_balance` diminue de `50.00` et `available_balance` augmente de `+105.00` (mise + profit net de `55.00`).

---

## 5. Concurrence, verrouillage et réconciliation

### 5.1 Séquence transactionnelle anti-concurrence (`RG-015`)

```mermaid
sequenceDiagram
    participant C as "Client (Web / Mobile)"
    participant API as "SimulationService"
    participant DB as "MySQL / PostgreSQL"

    C->>API: "POST /api/v1/tickets (idempotency_key)"
    API->>DB: "BEGIN TRANSACTION"
    API->>DB: "SELECT * FROM portfolios WHERE id = ? FOR UPDATE"
    API->>DB: "Vérifier idempotency_key & available_balance >= stake"
    alt Solde suffisant & pré-match valide
        API->>DB: "INSERT INTO tickets + ticket_selections (odds_snapshot_id)"
        API->>DB: "INSERT INTO portfolio_transactions (type = stake_lock)"
        API->>DB: "UPDATE portfolios SET available_balance = ..., locked_balance = ..."
        API->>DB: "COMMIT"
        API-->>C: "201 Created (Ticket pending)"
    else Conflit / Solde insuffisant / Hors délai
        API->>DB: "ROLLBACK"
        API-->>C: "422 Unprocessable Entity"
    end
```

### 5.2 Réconciliation périodique d'intégrité (`UC-019`)

Un job planifié quotidiennement (et exécutable à la demande par un `Admin`) vérifie les deux invariants fondamentaux sur chaque portefeuille actif :

$$\text{available\_balance} \stackrel{?}{=} \sum_{i \in \text{ledger}} \text{amount}_i \qquad \text{et} \qquad \text{locked\_balance} \stackrel{?}{=} \sum_{i \in \text{ledger}} \text{locked\_delta}_i$$

- En cas d'écart strictement différent de `0.00`, le portefeuille est automatiquement passé au statut `frozen`, un événement critique est logué dans `audit_logs` et une alerte immédiate est transmise aux `super_admin`.
- Aucune auto-correction silencieuse n'est jamais tolérée sur un grand livre comptable.
