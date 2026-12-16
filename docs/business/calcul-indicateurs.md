# Calcul des Indicateurs et KPI — BETLAB

> **Statut** : Référentiel mathématique canonique (v1.0)  
> **Domaines** : `Bankroll`, `Simulation`, `Backtesting`, `Gamification`  
> **Règles liées** : `RG-008`, `RG-045`, `RG-046`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Conventions numériques et arrondis

- Tous les calculs intermédiaires sont effectués en arithmétique décimale exacte (`bcmath` avec échelle interne ≥ 8 décimales).
- Stockage final :
  - Montants monétaires virtuels : `DECIMAL(15,2)`, arrondi `ROUND_HALF_UP`.
  - Cotes, taux et pourcentages : `DECIMAL(10,4)` en base de données (affichage UI arrondi à 2 décimales pour les `%` et 2 ou 3 décimales pour les cotes selon contexte, avec précision complète disponible au survol/export).
- **Gestion stricte des divisions par zéro (`RG-046`)** : Lorsque le dénominateur d'un ratio vaut `0`, la valeur API retournée est `null` (affichée `N/A` dans l'interface) — jamais `NaN`, `Infinity` ou une exception non gérée.

---

## 2. Définitions mathématiques formelles des KPI obligatoires

Soit un ensemble ordonné chronologiquement (par date de règlement `settled_at ASC, id ASC`) de paris réglés appartenant à un portefeuille ou à un backtest, partant d'un capital initial virtuel $B_0 > 0$.

### 2.1 Compteurs de base

| Indicateur | Clé JSON / SQL | Formule | Remarques |
| :--- | :--- | :--- | :--- |
| Paris gagnés | `won_bets` | $\lvert \{ i \mid \text{status}_i = \text{won} \} \rvert$ | Entier $\ge 0$ |
| Paris perdus | `lost_bets` | $\lvert \{ i \mid \text{status}_i = \text{lost} \} \rvert$ | Entier $\ge 0$ |
| Paris remboursés | `refunded_bets` | $\lvert \{ i \mid \text{status}_i = \text{refunded} \} \rvert$ | Entier $\ge 0$ (`void` intégral) |
| Paris annulés | `cancelled_bets` | $\lvert \{ i \mid \text{status}_i = \text{cancelled} \} \rvert$ | Annulés pré-match (exclus des stats de performance) |
| **Paris décidés** | `decided_bets` | $\text{won\_bets} + \text{lost\_bets}$ | **Exclut strictement `refunded`, `cancelled`, `void`** (`RG-045`) |
| Total paris réglés | `settled_bets_total` | $\text{won\_bets} + \text{lost\_bets} + \text{refunded\_bets}$ | Inclut les remboursements pour transparence |

### 2.2 Volumes financiers virtuels

| Indicateur | Clé JSON / SQL | Formule | Remarques |
| :--- | :--- | :--- | :--- |
| **Mise effective risquée** | `effective_staked` | $\sum_{i \in \text{won} \cup \text{lost}} S_i$ | **Exclut les mises remboursées** (`refunded`) afin de ne pas diluer artificiellement le Yield. |
| Mise totale engagée | `total_staked_all` | $\sum_{i \in \text{won} \cup \text{lost} \cup \text{refunded}} S_i$ | Suit le volume brut total passé en règlement (inclut `refunded`). |
| **Gains virtuels bruts** | `gross_virtual_winnings` | $\sum_{i \in \text{won}} P_i$ | Somme des payouts bruts des tickets `won` ($P_i = \text{round}_2(S_i \times O_{\text{eff}, i})$). N'inclut pas les remboursements de mise `refunded`. |
| **Profit net virtuel** | `net_profit` | $\sum_{i \in \text{won}} (P_i - S_i) - \sum_{j \in \text{lost}} S_j$ | Équivalent algébrique : $\text{gross\_virtual\_winnings} - \text{effective\_staked}$. |
| Capital virtuel final | `final_capital` | $B_0 + \text{net\_profit}$ | Pour un portefeuille sans ajustement admin et sans pari `pending`. |

### 2.3 Ratios de rentabilité et taux de réussite

| Indicateur | Clé JSON / SQL | Formule | Cas dénominateur = 0 |
| :--- | :--- | :--- | :---: |
| **Taux de réussite (Win Rate)** | `win_rate_pct` | $\left(\frac{\text{won\_bets}}{\text{decided\_bets}}\right) \times 100$ | `null` |
| **Yield (Rendement sur mises)** | `yield_pct` | $\left(\frac{\text{net\_profit}}{\text{effective\_staked}}\right) \times 100$ | `null` |
| **ROI (Rendement sur capital initial)** | `roi_pct` | $\left(\frac{\text{net\_profit}}{B_0}\right) \times 100$ | `null` (impossible si $B_0 > 0$) |

> **Distinction pédagogique majeure (obligatoire dans l'UI BETLAB)** :
> - **Win Rate (`win_rate_pct`)** : Mesure la fréquence de succès, mais **ne dit rien de la rentabilité** sans la cote moyenne (gagner 70 % des paris à cote `1.30` est perdant : $0.70 \times 1.30 - 1 = -9\%$ de Yield ; gagner 40 % à cote `2.80` est gagnant : $0.40 \times 2.80 - 1 = +12\%$ de Yield).
> - **Yield (`yield_pct`)** : Mesure l'**efficacité intrinsèque de la sélection** (combien de centimes de profit net sont générés par euro/XAF/dollar réellement risqué). C'est l'indicateur roi pour juger la qualité d'une stratégie indépendamment du levier de mise.
> - **ROI (`roi_pct`)** : Mesure la **croissance globale du capital initial** $B_0$. Il dépend à la fois du Yield, du nombre de paris (rotation du capital) et de l'agressivité de la méthode de mise.
> - **Net Profit (`net_profit`)** : Résultat absolu dans la devise virtuelle du portefeuille.

### 2.4 Courbe d'équité et Drawdown maximal

Soit la séquence d'équité $E_0, E_1, \dots, E_n$ où $E_0 = B_0$ et, après chaque pari réglé $i \in \{1..n\}$ (dans l'ordre chronologique de règlement) :
$$E_i = E_{i-1} + \Delta_i \quad \text{avec} \quad \Delta_i = \begin{cases} P_i - S_i & \text{si won} \\ -S_i & \text{si lost} \\ 0 & \text{si refunded} \end{cases}$$

Pour chaque point $i \in \{0..n\}$ :
- **Pic historique courant** : $\text{peak}_i = \max_{0 \le k \le i} E_k$
- **Drawdown absolu courant** : $\text{dd\_abs}_i = \text{peak}_i - E_i \ge 0$
- **Drawdown relatif courant (%)** :
  $$\text{dd\_pct}_i = \begin{cases} \left(\frac{\text{peak}_i - E_i}{\text{peak}_i}\right) \times 100 & \text{si } \text{peak}_i > 0 \\ 0.0000 & \text{si } \text{peak}_i \le 0 \end{cases}$$

Indicateurs agrégés de Drawdown :
- **`max_drawdown_abs`** : $\max_{0 \le i \le n} (\text{dd\_abs}_i)$ (`DECIMAL(15,2)`)
- **`max_drawdown_pct`** : $\max_{0 \le i \le n} (\text{dd\_pct}_i)$ (`DECIMAL(10,4)`)
- **`max_drawdown_peak_equity`**, **`max_drawdown_trough_equity`**, **`max_drawdown_duration_bets`** : informations complémentaires pour l'analyse du risque.

### 2.5 Cotes et séries (Streaks)

| Indicateur | Clé JSON / SQL | Définition |
| :--- | :--- | :--- |
| Cote moyenne | `avg_odds` | Moyenne arithmétique des cotes effectives $O_{\text{eff}}$ sur les `decided_bets` (`null` si `decided_bets = 0`). |
| Cote moyenne gagnante | `avg_winning_odds` | Moyenne des $O_{\text{eff}}$ sur les `won_bets` (`null` si `won_bets = 0`). |
| Cote minimale / maximale | `min_odds`, `max_odds` | Minimum et maximum des $O_{\text{eff}}$ sur les `decided_bets`. |
| Plus longue série de gains | `longest_winning_streak` | Longueur maximale d'une sous-séquence consécutive de `won` (les paris `refunded` sont **neutres** : ils n'incrémentent ni ne brisent une série en cours). |
| Plus longue série de pertes | `longest_losing_streak` | Longueur maximale d'une sous-séquence consécutive de `lost` (`refunded` neutres). |
| Série en cours | `current_streak_type`, `current_streak_length` | `won`/`lost`/`none` et longueur courante. |

### 2.6 Ventilations analytiques obligatoires (Breakdowns)

Le service KPI produit automatiquement des sous-agrégations (`decided_bets`, `won_bets`, `lost_bets`, `effective_staked`, `net_profit`, `win_rate_pct`, `yield_pct`, `avg_odds`) selon **4 axes** :
1. **Par compétition** (`by_competition`)
2. **Par marché** (`by_market` : `1X2`, `OVER_GOALS`, `BTTS`, etc.)
3. **Par tranche de cote** (`by_odds_bucket`) — bornes canoniques fixes :
   - `<1.50` : $o < 1.5000$
   - `1.50-1.99` : $1.5000 \le o \le 1.9999$
   - `2.00-2.99` : $2.0000 \le o \le 2.9999$
   - `3.00+` : $o \ge 3.0000$
4. **Par période temporelle** (`by_period` : mensuelle `YYYY-MM` et hebdomadaire ISO `YYYY-Www`).

---

## 3. Jeu de données chiffré de référence (Fixture officielle pour Tests Unitaires)

Le jeu de données ci-dessous sert de **vecteur de test canonique** pour les tests unitaires PHPUnit du `KpiCalculatorService`.

### 3.1 Paramètres et série de 8 paris réglés

- **Capital initial virtuel** : $B_0 = \mathbf{1\,000.00\text{ EUR}}$

| # | Date règlement (UTC) | Compétition | Marché | Tranche cote | Statut | Mise $S_i$ | Cote eff. $O_i$ | Payout $P_i$ | Profit $\Delta_i$ | Équité $E_i$ | Pic $\text{peak}_i$ | DD abs | DD % |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 0 | — | — | — | — | *Initial* | — | — | — | — | `1000.00` | `1000.00` | `0.00` | `0.0000%` |
| 1 | `2026-01-05` | Ligue 1 | `1X2` | `2.00-2.99` | `won` | `50.00` | `2.1000` | `105.00` | `+55.00` | `1055.00` | `1055.00` | `0.00` | `0.0000%` |
| 2 | `2026-01-12` | Ligue 1 | `OVER_GOALS` | `1.50-1.99` | `lost` | `50.00` | `1.8500` | `0.00` | `-50.00` | `1005.00` | `1055.00` | `50.00` | `4.7393%` |
| 3 | `2026-01-19` | Premier League | `BTTS` | `1.50-1.99` | `lost` | `50.00` | `1.9000` | `0.00` | `-50.00` | `955.00` | `1055.00` | `100.00` | `9.4787%` |
| 4 | `2026-01-26` | Premier League | `1X2` | `2.00-2.99` | `refunded` | `40.00` | `1.0000` | `40.00` | `0.00` | `955.00` | `1055.00` | `100.00` | `9.4787%` |
| 5 | `2026-02-02` | Premier League | `1X2` | `3.00+` | `lost` | `50.00` | `3.2000` | `0.00` | `-50.00` | `905.00` | `1055.00` | **`150.00`** | **`14.2180%`** |
| 6 | `2026-02-09` | Ligue 1 | `OVER_GOALS` | `2.00-2.99` | `won` | `50.00` | `2.4000` | `120.00` | `+70.00` | `975.00` | `1055.00` | `80.00` | `7.5829%` |
| 7 | `2026-02-16` | Ligue 1 | `BTTS` | `1.50-1.99` | `won` | `50.00` | `1.7500` | `87.50` | `+37.50` | `1012.50` | `1055.00` | `42.50` | `4.0284%` |
| 8 | `2026-02-23` | Premier League | `DOUBLE_CHANCE` | `<1.50` | `won` | `100.00` | `1.4000` | `140.00` | `+40.00` | **`1052.50`** | `1055.00` | `2.50` | `0.2370%` |

### 3.2 Résultats exacts attendus (Assertions de test)

| Indicateur | Calcul exact | Valeur attendue exacte |
| :--- | :--- | :---: |
| `won_bets` | Paris #1, #6, #7, #8 | **`4`** |
| `lost_bets` | Paris #2, #3, #5 | **`3`** |
| `refunded_bets` | Pari #4 | **`1`** |
| `decided_bets` | $4 + 3$ | **`7`** |
| `win_rate_pct` | $(4 / 7) \times 100 = 57.142857...$ | **`57.1429`** |
| `effective_staked` | $50 + 50 + 50 + 50 + 50 + 50 + 100$ *(exclut #4 = 40.00)* | **`400.00`** |
| `total_staked_all` | $400.00 + 40.00$ | **`440.00`** |
| `gross_virtual_winnings` | $105.00 + 120.00 + 87.50 + 140.00$ | **`452.50`** |
| `net_profit` | $(55 + 70 + 37.50 + 40) - (50 + 50 + 50) = 202.50 - 150.00 = 452.50 - 400.00$ | **`52.50`** |
| `final_capital` | $1000.00 + 52.50$ | **`1052.50`** |
| `yield_pct` | $(52.50 / 400.00) \times 100$ | **`13.1250`** |
| `roi_pct` | $(52.50 / 1000.00) \times 100$ | **`5.2500`** |
| `max_drawdown_abs` | Pic `1055.00` (#1) → Creux `905.00` (#5) | **`150.00`** |
| `max_drawdown_pct` | $(150.00 / 1055.00) \times 100 = 14.218009...$ | **`14.2180`** |
| `avg_odds` *(decided)* | $(2.10 + 1.85 + 1.90 + 3.20 + 2.40 + 1.75 + 1.40) / 7 = 14.60 / 7$ | **`2.0857`** |
| `min_odds` / `max_odds` *(decided)* | min(#8), max(#5) | **`1.4000`** / **`3.2000`** |
| `longest_winning_streak` | Paris #6 → #7 → #8 | **`3`** |
| `longest_losing_streak` | Paris #2 → #3 → *(Pari #4 refunded neutre)* → #5 | **`3`** |

> **Vérification importante sur la série perdante** : Le pari #4 (`refunded`) étant neutre, la séquence `#2 (lost), #3 (lost), #4 (refunded), #5 (lost)` produit bien une série continue de **`3` pertes consécutives** (`longest_losing_streak = 3`). C'est un cas limite classique explicitement vérifié en test unitaire.
