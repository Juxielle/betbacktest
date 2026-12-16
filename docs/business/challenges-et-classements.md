# Challenges, Classements et Gamification — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : `Gamification`  
> **Règles liées** : `RG-003`, `RG-061`, `RG-062`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Finalité pédagogique et principe non-monétaire

La gamification dans BETLAB vise à encourager la **discipline analytique**, la **gestion maîtrisée du risque** et la **régularité d'apprentissage** — jamais la prise de risque inconsidérée ni le *all-in*.

> **Clause Non-Monétaire V1 (`RG-003`)** : Aucun challenge, classement, badge ou niveau ne donne lieu à une récompense en argent réel, en crypto-actifs, en bons d'achat convertibles ou en crédits transférables en V1. Les récompenses sont exclusivement **honorifiques et pédagogiques** (XP, niveaux, badges de profil, trophées virtuels de saison).

---

## 2. Fonctionnement des Challenges hebdomadaires et mensuels

### 2.1 Types de challenges

| Type | Durée typique | Capital initial standardisé | Seuil minimal anti-chance (`min_decided_bets`) | Périmètre |
| :--- | :--- | :---: | :---: | :--- |
| **Challenge Hebdomadaire** | 7 jours UTC (Lundi 00:00 → Dimanche 23:59) | `1 000.00` (unités virtuelles) | `10` paris décidés | Compétitions Football de la semaine |
| **Challenge Mensuel** | Mois calendaire UTC (1er 00:00 → dernier jour 23:59) | `1 000.00` (unités virtuelles) | `25` paris décidés | Ensemble des compétitions éligibles du mois |
| **Challenge Thématique** *(optionnel admin)* | Ex. Phase finale d'une grande compétition | Configurable (ex. `1 000.00`) | Configurable (ex. `15`) | Compétition(s) et/ou marché(s) ciblé(s) |

### 2.2 Règles strictes d'équité (`RG-061`)

1. **Portefeuille dédié standardisé** : Lorsqu'un utilisateur rejoint un challenge, le système crée automatiquement un portefeuille virtuel dédié (`is_challenge_portfolio = true`, `challenge_id = ...`) doté exactement du **même capital initial virtuel** (ex. `1 000.00`) pour tous les participants, quel que soit leur abonnement (`free`, `starter`, `pro`, `premium`).
2. **Plafond de mise anti-tapis (Anti-All-In)** : Chaque challenge configure une mise maximale par ticket en pourcentage du capital initial ou courant (ex. `max_stake_pct = 10.00%`, soit `100.00` max par ticket sur un capital de `1 000.00`), empêchant qu'un participant gagne un classement sur un unique coup de chance à tapis.
3. **Verrouillage des règles au démarrage** : Une fois la date `starts_at` atteinte, un administrateur ne peut plus modifier le capital initial, le seuil `min_decided_bets` ni le critère de classement d'un challenge actif.
4. **Unicité de participation** : 1 seul portefeuille par utilisateur et par challenge. Aucune réinitialisation de portefeuille challenge n'est autorisée en cours de challenge.
5. **Périmètre des tickets éligibles** : Seuls les tickets validés sur le portefeuille challenge, portant sur des matchs dont le coup d'envoi et le règlement interviennent dans la fenêtre officielle `[starts_at, ends_at]` (avec période tampon de règlement de +24h après `ends_at`), sont comptabilisés dans le classement final.

---

## 3. Règles de classement et critères anti-chance (`RG-062`)

### 3.1 Qualification au classement officiel
- Un participant n'entre dans le **classement officiel qualifié** que lorsque `decided_bets >= challenge.min_decided_bets`.
- Les participants n'ayant pas encore atteint ce seuil voient leur propre progression affichée à part (*« 6 / 10 paris décidés pour être qualifié »*).

### 3.2 Critères de classement et départage (Tie-Breakers)

Chaque challenge déclare un critère principal (`ranking_metric` : par défaut **`roi_pct`** ou **`yield_pct`** selon le type de challenge). En cas d'égalité exacte, la cascade de départage déterministe est appliquée :

1. **Critère principal** : `roi_pct DESC` (ou `yield_pct DESC` si challenge « Efficacité / Yield »).
2. **Départage 1 (Maîtrise du risque)** : `max_drawdown_pct ASC` (le plus faible drawdown l'emporte).
3. **Départage 2 (Efficacité complémentaire)** : `yield_pct DESC` (si critère principal = ROI) ou `roi_pct DESC` (si critère principal = Yield).
4. **Départage 3 (Volume d'échantillon)** : `decided_bets DESC` (meilleure solidité statistique).
5. **Départage 4 (Ancienneté d'inscription)** : `joined_at ASC`.

### 3.3 Recalcul et gel du classement
- Pendant le challenge, le classement est recalculé de manière asynchrone (à chaque lot de règlements ou via job périodique toutes les 15 minutes) et mis en cache Redis.
- À `ends_at + 24h` (fenêtre d'attente des derniers résultats), le challenge passe au statut `finalized` : un instantané immuable `challenge_leaderboard_snapshots` est gelé, les badges podium et points XP sont attribués, et les notifications de clôture sont diffusées.

---

## 4. Système de Badges, Niveaux (XP) et Objectifs Pédagogiques

### 4.1 Niveaux et expérience (XP)
Les points d'expérience récompensent les **bonnes pratiques méthodologiques** (et non le simple volume compulsif) :

| Action pédagogique validée | XP attribués | Plafond anti-spam |
| :--- | :---: | :--- |
| Compléter son premier portefeuille virtuel & choisir une méthode de mise | `+50 XP` | Unique |
| Créer sa première stratégie structurée (`AND`/`OR`) | `+75 XP` | Unique |
| Lancer et analyser son premier backtest complet | `+100 XP` | Unique |
| Exécuter un backtest avec validation *Train/Validation* ou *Walk-Forward* | `+150 XP` | 1× / semaine |
| Atteindre 30 paris décidés sur un portefeuille en respectant un drawdown `< 20%` | `+200 XP` | 1× / portefeuille |
| Se qualifier sur un challenge hebdomadaire (`>= min_decided_bets`) | `+100 XP` | 1× / challenge |
| Terminer dans le Top 10 % d'un challenge mensuel | `+300 XP` | 1× / challenge |

### 4.2 Catalogue initial des Badges

| Code Badge | Nom | Critère d'attribution vérifié automatiquement |
| :--- | :--- | :--- |
| `FIRST_TICKET` | **Premier Pas Virtuel** | 1er ticket réglé (`won`, `lost` ou `refunded`). |
| `DISCIPLINED_MANAGER` | **Gardien de Bankroll** | ≥ 30 paris décidés sur un même portefeuille avec `max_drawdown_pct <= 15.00%`. |
| `QUANT_EXPLORER` | **Explorateur Quantitatif** | 1er backtest terminé sur au moins 100 matchs évalués. |
| `ANTI_OVERFITTER` | **Rigueur Scientifique** | 5 backtests réalisés avec split *Train/Validation* ou *Walk-Forward*. |
| `POSITIVE_YIELD_30` | **Yield Positif Confirmé** | `yield_pct > 0.00%` sur un portefeuille comptant au moins 30 paris décidés. |
| `CHALLENGE_FINISHER` | **Compétiteur Régulier** | Qualification complète sur 3 challenges consécutifs. |
| `PODIUM_MONTHLY` | **Podium Mensuel** | Top 3 d'un challenge mensuel finalisé (titre purement honorifique). |

### 4.3 Objectifs d'apprentissage guidés (Learning Objectives)
Lors de l'onboarding et dans le tableau de bord, un parcours pédagogique optionnel accompagne les débutants en 5 jalons :
1. Comprendre son capital virtuel et la règle du 1–3 % par mise.
2. Placer un ticket simple pré-match et observer la différence entre solde disponible et solde engagé.
3. Lire son Yield, son ROI et son Drawdown maximal.
4. Construire une stratégie simple sur un marché (ex. `OVER_GOALS 2.5`) et la backtester.
5. Vérifier la taille d'échantillon minimale (`>= 30` paris) avant toute conclusion.
