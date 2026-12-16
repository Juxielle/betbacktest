# Gestion des Données Sportives et Marchés — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaines** : `Sports`, `Odds`  
> **Règles liées** : `RG-007`, `RG-011`, `RG-032`, `RG-033`, `RG-047` à `RG-050`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Extensibilité multi-sports (démarrage Football)

Bien que la **V1 (MVP)** se concentre exclusivement sur le **Football**, le modèle de données et les contrats de services sont nativement conçus pour le **multi-sports** (Tennis, Basketball, Rugby en V2+) sans refactoring structurel :

- Hiérarchie canonique : `Sport` → `Country` → `Competition` → `Season` → `Match` (reliant `home_team` et `away_team` dans `teams`).
- Les résultats d'un match stockent des champs génériques structurés (`home_score_ft`, `away_score_ft`, `home_score_ht`, `away_score_ht`, plus un champ extensible `period_scores` JSON pour les sets/quart-temps futurs).
- Les marchés et règles de règlement sont enregistrés par sport via un registre polymorphique `MarketRuleRegistry` implémentant `MarketRuleInterface`.

---

## 2. Taxonomie officielle de provenance des données (`data_origin`)

Conformément aux règles `RG-047` et `RG-048`, tout match, statistique ou snapshot de cote est étiqueté par l'énumération stricte `data_origin` :

| Valeur `data_origin` | Définition | Usage autorisé en Production | Affichage UI |
| :--- | :--- | :---: | :--- |
| **`verified_historical`** | Données sportives et/ou cotes historiques vérifiées provenant d'un fournisseur agréé ou d'un jeu de données historique consolidé et audité. | ✅ Oui (Simulation & Backtest) | Badge « Historique vérifié » |
| **`live_provider`** | Données pré-match et résultats ingérés en temps réel/quasi-réel depuis un fournisseur connecté (`API-Football`, `The Odds API`, `Sportmonks`...). | ✅ Oui (Simulation & Backtest ultérieur) | Badge « Flux fournisseur » + horodatage UTC |
| **`synthetic_dev`** | Données générées synthétiquement par nos seeders pour le développement local, les tests automatisés ou les démos sandbox. | ❌ **STRICTEMENT INTERDIT EN PROD** | Bandeau d'avertissement permanent « Données synthétiques de test — Non réelles » |
| **`unavailable`** | Donnée absente ou fournisseur indisponible au moment de la capture (aucune cote ou aucun résultat connu). | ✅ Oui (marqueur d'absence explicite) | Affichage « Indisponible » (jamais remplacé par une valeur inventée) |

---

## 3. Règles formelles de règlement des 9 marchés Football initiaux

Tous les marchés initiaux s'évaluent sur le **score officiel à la fin du temps réglementaire (90 min + temps additionnel, hors prolongations et tirs au but)** (`RG-033`).

Notations :
- $H_{HT}, A_{HT}$ : buts domicile / extérieur à la mi-temps (45' + temps additionnel).
- $H_{FT}, A_{FT}$ : buts domicile / extérieur à la fin du temps réglementaire (90' + temps additionnel).
- $T_{FT} = H_{FT} + A_{FT}$ : nombre total de buts en temps réglementaire.
- **Cas `void` global** : Si le match passe au statut `cancelled`, `abandoned` (sans score officiel entériné par la fédération) ou `postponed` au-delà de la fenêtre de report configurée (défaut : **48 heures** après le `kickoff_at` initial), toutes les sélections associées sont réglées **`void`**.

| # | `market_code` | Classe `MarketRuleInterface` | Sélections / Paramètres | Condition exacte de gain (`won`) | Condition de perte (`lost`) |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | **`1X2`** | `OneXTwoRule` | `HOME` (`1`), `DRAW` (`X`), `AWAY` (`2`) | `HOME`: $H_{FT} > A_{FT}$ ; `DRAW`: $H_{FT} = A_{FT}$ ; `AWAY`: $H_{FT} < A_{FT}$ | Complémentaire |
| 2 | **`DOUBLE_CHANCE`** | `DoubleChanceRule` | `1X`, `X2`, `12` | `1X`: $H_{FT} \ge A_{FT}$ ; `X2`: $A_{FT} \ge H_{FT}$ ; `12`: $H_{FT} \ne A_{FT}$ | Complémentaire |
| 3 | **`OVER_GOALS`** | `OverGoalsRule` | `line_value` $L \in \{0.5, 1.5, 2.5, 3.5, 4.5, \dots\}$ | $T_{FT} > L$ (ex. pour `2.5` : $T_{FT} \ge 3$) | $T_{FT} \le L$ *(pour lignes demi-entières, jamais de push)* |
| 4 | **`UNDER_GOALS`** | `UnderGoalsRule` | `line_value` $L \in \{0.5, 1.5, 2.5, 3.5, 4.5, \dots\}$ | $T_{FT} < L$ (ex. pour `2.5` : $T_{FT} \le 2$) | $T_{FT} \ge L$ |
| 5 | **`BTTS`** | `BttsRule` | `YES`, `NO` | `YES`: $(H_{FT} \ge 1) \land (A_{FT} \ge 1)$ ; `NO`: $(H_{FT} = 0) \lor (A_{FT} = 0)$ | Complémentaire |
| 6 | **`EXACT_SCORE`** | `ExactScoreRule` | `selection_code` `"h-a"` (ex. `"2-1"`, `"0-0"`, ou `"OTHER"`) | $(H_{FT} = h) \land (A_{FT} = a)$ | Complémentaire |
| 7 | **`TOTAL_GOALS_RANGE`** | `TotalGoalsRangeRule` | `min_goals`, `max_goals` (ex. `0-1`, `2-3`, `4-6`, `7+`) | $\text{min\_goals} \le T_{FT} \le \text{max\_goals}$ (si borne haute ouverte `7+` : $T_{FT} \ge 7$) | Hors intervalle |
| 8 | **`HALFTIME_RESULT`** | `HalftimeResultRule` | `HOME` (`1`), `DRAW` (`X`), `AWAY` (`2`) | `HOME`: $H_{HT} > A_{HT}$ ; `DRAW`: $H_{HT} = A_{HT}$ ; `AWAY`: $H_{HT} < A_{HT}$ | Complémentaire *(si score HT manquant → reste `pending` + alerte admin)* |
| 9 | **`HT_FT`** | `HtFtRule` | `1/1`, `1/X`, `1/2`, `X/1`, `X/X`, `X/2`, `2/1`, `2/X`, `2/2` | Résultat mi-temps = partie gauche **ET** résultat fin de match = partie droite | Complémentaire |

> **Extensibilité** : Pour ajouter un futur marché (ex. `ASIAN_HANDICAP` ou `TEAM_TOTAL_GOALS`), il suffit d'ajouter une entrée dans la table `markets` et d'enregistrer une nouvelle classe implémentant `MarketRuleInterface::evaluate(MatchResultDTO $result, SelectionDTO $selection): SelectionOutcomeEnum` sans modifier le moteur de règlement ni le moteur de backtesting.

---

## 4. Interfaces agnostiques des fournisseurs (`RG-050`)

Aucun contrôleur, job ou service métier ne dépend directement d'un fournisseur tiers. Trois contrats PHP stricts isolent totalement la couche d'ingestion :

```mermaid
classDiagram
    class SportsDataProviderInterface {
        <<interface>>
        +fetchCompetitions(string $sportCode) Collection
        +fetchSeasons(string $competitionExternalId) Collection
        +fetchTeams(string $competitionExternalId, string $season) Collection
        +fetchFixtures(string $competitionExternalId, Carbon $fromUtc, Carbon $toUtc) Collection
        +getProviderCode() string
    }

    class OddsProviderInterface {
        <<interface>>
        +fetchPreMatchOdds(string $matchExternalId, array $marketCodes) Collection
        +fetchHistoricalPreMatchOdds(string $matchExternalId, Carbon $beforeUtc) Collection
        +supportsHistoricalOdds() bool
        +getProviderCode() string
    }

    class ResultsProviderInterface {
        <<interface>>
        +fetchMatchResults(array $matchExternalIds) Collection
        +fetchUpdatedResultsSince(Carbon $sinceUtc) Collection
        +getProviderCode() string
    }

    class ProviderOrchestratorService {
        +syncFixtures()
        +capturePreMatchOdds()
        +syncResultsAndTriggerSettlement()
    }

    ProviderOrchestratorService --> SportsDataProviderInterface
    ProviderOrchestratorService --> OddsProviderInterface
    ProviderOrchestratorService --> ResultsProviderInterface
```

---

## 5. Analyse comparative des fournisseurs réels (Quotas & Limites Historiques)

Le choix d'un fournisseur de données sportives et de cotes impacte directement le coût SaaS et la profondeur du backtesting. Voici l'analyse factuelle des 3 principaux acteurs du marché Football :

| Critère | **API-Football (API-Sports)** | **The Odds API** | **Sportmonks (Football API v3)** |
| :--- | :--- | :--- | :--- |
| **Points forts** | Très large couverture Football (> 1 000 ligues), calendrier, scores HT/FT, stats détaillées, prix d'entrée abordable. | Spécialiste multi-bookmakers des cotes pré-match et de **snapshots historiques de cotes** horodatés (depuis mi-2020 selon marchés). | Qualité de données professionnelle, modèles riches (statistiques avancées, prédictions, cotes pré-match, webhooks), excellente structuration REST v3. |
| **Couverture marchés initiaux** | Bonne sur pré-match (`1X2`, `Over/Under`, `BTTS`, `Double Chance`, `Exact Score`, `HT/FT`). | Excellente sur `h2h` (`1X2`) et `totals` (`Over/Under`) ; marchés secondaires (`BTTS`, `HT/FT`, `Exact Score`) variables selon régions/plans. | Très complète sur l'ensemble des 9 marchés initiaux (selon add-on Odds). |
| **Limites sur les cotes historiques** | ⚠️ **Limite majeure** : API-Football ne conserve typiquement les cotes pré-match que sur une fenêtre glissante courte (quelques jours/semaines). Il faut **capturer et archiver nos propres snapshots** au fil de l'eau ! | ✅ Propose un endpoint dédié `/historical/sports/{sport}/odds` horodaté, mais **coûteux en crédits** (chaque appel historique consomme 10× les crédits d'un appel standard). | ✅ Cotes pré-match disponibles et historisables, mais les historiques profonds multi-saisons exigent des plans entreprise coûteux. |
| **Quotas & Rate Limits** | Plans journaliers (ex. 100 req/j gratuit, 7 500 à 150 000 req/j payants), ~300–450 req/min. | Facturation par crédits mensuels (ex. 500 gratuit, 20k à 5M crédits/mois). | Plans mensuels par nombre d'appels/heure (ex. 3 000 req/heure par entité). |
| **Stratégie recommandée pour BETLAB** | **Source principale `SportsDataProvider` + `ResultsProvider`** (calendriers, équipes, scores HT/FT, classements) + capture pré-match continue. | **Source complémentaire `OddsProvider`** pour les cotes pré-match multi-bookmakers et le rattrapage ciblé de snapshots historiques (`verified_historical`). | **Alternative premium V2** si montée en charge multi-ligues nécessitant des stats avancées unifiées sur un seul fournisseur. |

> **Enseignement architectural critique** : Parce que les cotes historiques sont chères ou éphémères chez les fournisseurs, **BETLAB doit thésauriser ses propres snapshots immuables (`odds_snapshots`) dès le premier jour de mise en production** (ex. capture à H-48, H-24, H-6, H-1 et H-10min avant `kickoff_at`). Ce patrimoine propriétaire de cotes pré-match horodatées constitue un actif stratégique majeur pour le moteur de backtesting.

---

## 6. Déduplication, qualité des données et gestion des manques

### 6.1 Déduplication multi-fournisseurs (`RG-049`)
Si `API-Football` fournit le calendrier/résultat et `The Odds API` fournit les cotes, une table dédiée `provider_entity_mappings` associe `(entity_type, entity_id, provider_code, external_id)` :
- Les compétitions et équipes sont mappées de façon explicite (assistée par normalisation + validation admin lors de l'activation d'une nouvelle compétition).
- Les matchs sont rapprochés par `(competition_id, home_team_id, away_team_id, kickoff_at ± 2h)` afin d'éviter tout doublon lors d'un décalage horaire mineur d'un match télévisé.

### 6.2 Gestion des anomalies et données manquantes
1. **Cotes manquantes** : Aucune cote n'est jamais extrapolée. En simulation, le marché concerné est affiché comme indisponible (`data_origin = unavailable`). En backtest, le match est écarté et compté dans `missing_odds_count`.
2. **Score mi-temps manquant** : Si un fournisseur retourne `FT = 2-1` mais `HT = null`, les marchés `1X2`, `OVER_GOALS`, `BTTS`, etc. sont réglés normalement, tandis que les sélections sur `HALFTIME_RESULT` et `HT_FT` restent `pending` et génèrent une alerte de qualité données dans la console Admin.
3. **Correction de score post-règlement** : Si une synchronisation ultérieure détecte un changement sur un match déjà `finished` (ex. tapis vert officiel ou erreur de flux corrigée), le système **ne modifie pas silencieusement les portefeuilles** : il crée une alerte `SCORE_DISCREPANCY` prioritaire dans la console Admin pour déclencher un re-règlement audité (`UC-025`).
4. **Cotes aberrantes** : Un filtre de cohérence à l'ingestion rejette toute cote `<= 1.0000`, toute cote `> 1000.0000` (configurable), ou tout marché 1X2 dont la somme des probabilités implicites $\sum (1/o_k)$ est aberrante (ex. `< 0.90` ou `> 1.35`), en journalisant l'anomalie sans corrompre la base.
