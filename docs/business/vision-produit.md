# Vision Produit — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine transversal** : Produit, Juridique & Éthique  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Synthèse exécutive

**BETLAB** est une plateforme SaaS internationale (Web et Mobile Flutter) dédiée à la **simulation virtuelle**, au **backtesting quantitatif** et à l'**entraînement méthodologique aux stratégies de paris sportifs**.

À l'instar des plateformes de *paper trading* et de backtesting financier utilisées sur les marchés boursiers (TradingView, QuantConnect), BETLAB permet aux utilisateurs d'élaborer, de tester sur des données historiques, de simuler en temps réel (en argent exclusivement virtuel) et de mesurer rigoureusement la rentabilité théorique, la variance et le risque de leurs méthodes avant toute prise de décision dans le monde réel.

> **Principe fondateur absolu (Zero Real Money)** : BETLAB n'est **en aucun cas** un opérateur de jeux d'argent, un bookmaker ou un intermédiaire financier. Aucun dépôt d'argent réel pour parier, aucun retrait de gains, aucun transfert pair-à-pair (P2P) et aucune récompense monétaire ne sont proposés sur la plateforme. Les abonnements payants donnent exclusivement accès à des fonctionnalités logicielles, des quotas de calcul et des outils analytiques avancés.

---

## 2. Configuration centralisée de la marque

Le nom commercial, le domaine et les métadonnées identitaires de la plateforme ne doivent jamais être codés en dur dans les vues, les notifications, les exports PDF/CSV ou les réponses API. Ils sont pilotés par une configuration unique côté backend (`config/betlab.php`) et propagés vers les clients Web (React) et Mobile (Flutter) via l'endpoint public `/api/v1/config/public`.

| Clé de configuration (`config/betlab.php`) | Variable d'environnement | Valeur par défaut | Usage |
| :--- | :--- | :--- | :--- |
| `betlab.app_name` | `BETLAB_APP_NAME` | `BETLAB` | Titres, e-mails, exports, mentions légales |
| `betlab.tagline` | `BETLAB_TAGLINE` | `Backtesting & Simulation Sportive Virtuelle` | Métadonnées SEO, onboarding |
| `betlab.default_locale` | `BETLAB_DEFAULT_LOCALE` | `fr` | Langue par défaut (`fr`, `en`) |
| `betlab.supported_locales` | `BETLAB_SUPPORTED_LOCALES` | `fr,en` | Internationalisation extensible |
| `betlab.supported_currencies` | `BETLAB_SUPPORTED_CURRENCIES` | `EUR,XAF,USD` | Devises d'affichage virtuel (sans conversion FX implicite) |
| `betlab.timezone` | `APP_TIMEZONE` | `UTC` | Stockage exclusif en `UTC` côté serveur |
| `betlab.legal_disclaimer_version` | `BETLAB_LEGAL_DISCLAIMER_VERSION` | `1.0.0` | Versionnement de l'acceptation légale utilisateur |

---

## 3. Positionnement et proposition de valeur

### 3.1 Problèmes adressés

1. **Absence d'outillage scientifique grand public** : La majorité des parieurs sportifs amateurs évaluent leurs stratégies de façon intuitive, biaisée par la mémoire sélective (*confirmation bias*), sans mesurer le *drawdown*, le *yield* réel ou la taille d'échantillon minimale.
2. **Coût financier de l'apprentissage** : Tester une méthode de gestion de bankroll (mise fixe, pourcentage, Kelly fractionné) ou une stratégie statistique directement chez un bookmaker expose le débutant à des pertes réelles rapides.
3. **Biais analytiques dans les tableurs artisanaux** : Les simulations faites manuellement sur Excel souffrent fréquemment de biais d'anticipation (*look-ahead bias*), d'erreurs de calcul sur les combinés (matchs annulés/void) ou d'absence de traçabilité des cotes pré-match.
4. **Manque d'accessibilité mobile en contexte de connectivité variable** : De nombreux utilisateurs internationaux (notamment en Afrique centrale — zone CEMAC/XAF — et en mobilité) ont besoin d'une application capable de préparer des simulations hors ligne avec synchronisation fiable et contrôlée.

### 3.2 Proposition de valeur différenciante

| Pilier | Description | Bénéfice utilisateur |
| :--- | :--- | :--- |
| **Zéro risque financier** | Portefeuilles 100 % virtuels à grand livre immuable (`portfolio_transactions`) | Apprentissage serein et discipline de gestion de capital |
| **Backtesting anti-biais** | Reconstruction chronologique *point-in-time*, cotes pré-match strictes, *walk-forward* et alertes d'overfitting | Mesure honnête et reproductible de la robustesse d'une stratégie |
| **Transparence des données** | Marquage systématique `data_origin` (`verified_historical`, `live_provider`, `synthetic_dev`, `unavailable`) | Aucune donnée synthétique n'est jamais présentée comme donnée réelle |
| **Expérience multiplateforme** | SaaS Web analytique (React) + App Mobile *Offline-First* (Flutter) sur une API Laravel unique | Analyse approfondie sur bureau, suivi et entraînement fluide en mobilité |
| **Écosystème gamifié équitable** | Challenges hebdomadaires/mensuels à capital initial standardisé, badges et niveaux pédagogiques | Motivation par la progression analytique et non par l'appât du gain |

---

## 4. Personas cibles

### Persona 1 — « Kevin, l'Apprenti Discipliné » (Segment Free / Starter)
- **Profil** : 24 ans, basé à Libreville (Gabon), devise d'affichage `XAF`, usage principalement mobile (Android) avec connexion 4G parfois instable.
- **Objectifs** : Apprendre les bases de la gestion de bankroll, comprendre la différence entre taux de réussite et *yield*, participer aux challenges mensuels sans perdre d'argent réel.
- **Besoins clés** : Interface mobile fluide, mode hors ligne consultatif et brouillons de tickets, didacticiels intégrés, accès gratuit généreux puis abonnement Starter accessible.

### Persona 2 — « Sarah, l'Analyste Stratège » (Segment Pro)
- **Profil** : 31 ans, data analyste en France, devise `EUR`, usage mixte Web (analyse approfondie le soir) et Mobile (consultation le week-end).
- **Objectifs** : Formaliser des règles statistiques précises (ex. *Over 2.5 buts* lorsque les deux équipes affichent une moyenne récente élevée et une cote comprise entre `1.80` et `2.30`), backtester sur 3 saisons complètes, comparer le Kelly fractionné face à la mise plate.
- **Besoins clés** : Constructeur de stratégies multi-groupes (`AND`/`OR`), split *train/validation*, courbes de *drawdown*, comparaison multi-stratégies, exports CSV/PDF.

### Persona 3 — « Marc, le Quantitatif / Formateur » (Segment Premium)
- **Profil** : 39 ans, créateur de contenu éducatif sur l'analyse sportive quantitative (international, `USD`/`EUR`), usage intensif Web.
- **Objectifs** : Exécuter des backtests *walk-forward* lourds sur de multiples compétitions, maintenir plusieurs portefeuilles virtuels spécialisés par marché (`1X2`, `BTTS`, `UNDER_GOALS`), démontrer scientifiquement les pièges statistiques (variance, *overfitting*) à son audience.
- **Besoins clés** : Quotas élevés de backtests asynchrones, historique étendu, indicateurs avancés, rapports exportables horodatés et reproductibles.

### Persona 4 — « Nadia, l'Administratrice Plateforme » (Rôle Admin / Super Admin)
- **Profil** : Responsable exploitation et qualité de données chez BETLAB.
- **Objectifs** : Superviser l'ingestion des flux sportifs et de cotes, auditer les règlements de tickets, gérer les plans tarifaires et coupons en base de données, surveiller la file Redis des backtests et maintenir la conformité.

---

## 5. Cadre juridique, conformité et éthique

### 5.1 Positionnement légal « Non-Gambling »

BETLAB est conçu dès son architecture (*Compliance by Design*) pour être qualifié de **logiciel d'analyse statistique, d'éducation et de simulation virtuelle**, hors du périmètre des opérateurs de jeux d'argent et de hasard :

1. **Absence de mise d'argent réel** : L'utilisateur ne verse jamais de fonds destinés à être risqués sur l'issue d'un événement sportif.
2. **Absence de valeur monétaire des unités virtuelles** : Les soldes virtuels (affichés en `EUR`, `XAF` ou `USD` pour le réalisme pédagogique) n'ont aucune valeur marchande, ne sont ni convertibles en monnaie fiduciaire ou crypto-actifs, ni échangeables entre utilisateurs.
3. **Absence de dotations financières en V1** : Les challenges et classements décernent exclusivement des points d'expérience (XP), des niveaux, des badges et une reconnaissance communautaire.
4. **Modèle économique purement SaaS** : La facturation concerne uniquement l'accès au logiciel, aux capacités de calcul (backtesting) et aux outils d'analyse, indépendamment de tout résultat virtuel.

### 5.2 Avertissements obligatoires (Disclaimers)

Les mentions suivantes doivent être affichées de manière visible lors de l'inscription, dans le pied de page Web, dans les écrans d'onboarding Mobile et en en-tête de tout rapport de backtest ou export :

- *« BETLAB est une plateforme 100 % virtuelle d'entraînement et d'analyse statistique. Aucun argent réel n'est misé, déposé ou gagné. »*
- *« Les performances passées observées lors d'un backtest ou d'une simulation virtuelle ne préjugent en aucun cas des résultats futurs. »*
- *« L'usage des analyses produites par BETLAB relève de l'entière responsabilité de l'utilisateur. »*

### 5.3 Conformité internationale, Gabon (CEMAC) et RGPD

| Juridiction / Cadre | Exigences clés intégrées à l'architecture BETLAB |
| :--- | :--- |
| **Union Européenne (RGPD / GDPR)** | Consentement explicite et journalisé, minimisation des données, droit d'accès et portabilité (export JSON des données personnelles), droit à l'effacement / anonymisation des comptes tout en préservant l'intégrité des journaux d'audit anonymisés, chiffrement TLS en transit et chiffrement des secrets au repos. |
| **République Gabonaise & Zone CEMAC** | Respect de la loi gabonaise n° 001/2011 relative à la protection des données à caractère personnel (APDPVP), affichage natif de la devise virtuelle `XAF` (Franc CFA), compatibilité prévue de la passerelle d'abonnement SaaS (`PaymentGatewayInterface`) avec les moyens de paiement locaux (Mobile Money via agrégateurs tels que CinetPay / Flutterwave / SingPay) en complément de Stripe pour l'international. Absence stricte d'activité de pari légalement réglementée (aucun agrément bookmaker requis car aucune mise réelle ni gain réel). |
| **App Stores (Apple App Store & Google Play)** | Conformité stricte aux directives *Simulated Gambling / Educational Analytics* : aucune intégration de liens d'affiliation vers des bookmakers dans le flux de simulation, distinction claire entre achats intégrés/abonnements SaaS et capital virtuel (impossible d'acheter du capital virtuel contre de l'argent réel). |
| **Prévention et éthique** | Limitation d'âge recommandée (18+ ou majorité légale locale selon juridiction), absence de mécaniques prédatrices (*dark patterns*, incitation à miser plus après une perte), mise en avant pédagogique de la variance, du *drawdown* maximal et des avertissements de sur-ajustement (*overfitting*). |

---

## 6. Périmètre MVP (V1) vs Feuille de route (V2 / V3)

### 6.1 Vue d'ensemble des phases

```mermaid
flowchart LR
    MVP["V1 — MVP (Production Initiale)"] --> V2["V2 — Expansion Analytique & Sports"]
    V2 --> V3["V3 — Écosystème Collaboratif & API"]

    subgraph MVP_Scope["Socle V1"]
        M1["Football — 9 marchés initiaux"]
        M2["Multi-portefeuilles & 6 méthodes de mise"]
        M3["Tickets simples & combinés (pré-match)"]
        M4["Constructeur de stratégies & Backtest async"]
        M5["4 plans SaaS & RBAC complet"]
        M6["Web React + Mobile Flutter Offline-First"]
        M7["Challenges, Badges & Notifications"]
    end

    subgraph V2_Scope["Extensions V2"]
        E1["Multi-sports (Tennis, Basketball)"]
        E2["Walk-Forward automatisé & Monte Carlo"]
        E3["Intégration PSP Mobile Money (XAF)"]
        E4["Partage de stratégies en lecture seule"]
    end

    subgraph V3_Scope["Extensions V3"]
        X1["API publique analytique (plan Enterprise)"]
        X2["Marchés asiatiques & Closing Line Value (CLV)"]
        X3["Modules pédagogiques certifiants"]
    end

    MVP -.-> MVP_Scope
    V2 -.-> V2_Scope
    V3 -.-> V3_Scope
```

### 6.2 Matrice détaillée MVP vs Post-MVP

| Domaine | Inclus dans la V1 (MVP) | Reporté en V2 / V3 |
| :--- | :--- | :--- |
| **Sports** | Football (architecture déjà multi-sports extensible) | Tennis, Basketball, Rugby, Sports US |
| **Marchés** | 9 marchés football (`1X2`, `DOUBLE_CHANCE`, `OVER_GOALS`, `UNDER_GOALS`, `BTTS`, `EXACT_SCORE`, `TOTAL_GOALS_RANGE`, `HALFTIME_RESULT`, `HT_FT`) | Handicaps asiatiques, Buteurs, Cartons/Corners, *Live Betting* |
| **Bankroll** | Portefeuilles multiples, `EUR`/`XAF`/`USD`, ledger immuable, 6 méthodes de mise | Simulation de portefeuilles corrélés, gestion multi-bookmakers virtuels |
| **Simulation** | Tickets simples et combinés pré-match, snapshots immuables, règlement automatique & admin | Simulation *In-Play* (en direct), Cash-out virtuel |
| **Backtesting** | Moteur chronologique anti-biais, *train/validation split*, *walk-forward* par fenêtre glissante, exécution asynchrone Redis, KPI complets | Simulations de Monte Carlo (10 000 tirages), optimisation bayésienne encadrée |
| **Synchronisation** | Mode *Offline-First* Flutter (Drift SQLite + outbox + détection conflits + contrôle pré-match serveur) | Résolution interactive avancée de conflits multi-appareils |
| **Monétisation** | Plans `free`, `starter`, `pro`, `premium`, Stripe + interface PSP agnostique, coupons, factures | Mobile Money natif zone CEMAC, abonnements équipes/écoles |
| **Gamification** | Challenges hebdo/mensuels standardisés, classements équitables, badges, niveaux/XP | Ligues privées entre amis, parcours de formation interactifs |

---

## 7. Architecture fonctionnelle en 11 domaines

L'ensemble des spécifications métier et techniques de BETLAB s'articule de manière strictement cohérente autour de **11 domaines backend** :

1. **Identity** : Authentification (Sanctum), profils, préférences (`fr`/`en`, devise par défaut), rôles RBAC, consentement légal.
2. **Subscription** : Plans, fonctionnalités configurables en base, quotas, essais gratuits, coupons, facturation, webhooks PSP.
3. **Sports** : Sports, pays, compétitions, saisons, équipes, matchs, classements et statistiques historiques point-in-time.
4. **Odds** : Fournisseurs de cotes, marchés, sélections, snapshots horodatés immuables, classification `data_origin`.
5. **Bankroll** : Portefeuilles virtuels, méthodes de mise, grand livre financier (`portfolio_transactions`), réconciliation.
6. **Simulation** : Tickets simples/combinés, validation pré-match, idempotence, règlement automatique et re-règlement audité.
7. **Strategy** : Définition structurée (groupes `AND`/`OR`, conditions typées), versionnement, comparaison multi-stratégies.
8. **Backtesting** : Exécution asynchrone, moteur chronologique anti-biais, calcul des KPI, courbes d'équité, diagnostics qualité.
9. **Gamification** : Challenges standardisés, classements pondérés anti-chance, badges, XP/niveaux, objectifs pédagogiques.
10. **Synchronization** : Réconciliation mobile *Offline-First*, file d'attente outbox, horodatage serveur souverain, journalisation des conflits.
11. **Administration** : Console de supervision, gouvernance des plans, gestion des flux de données, audit complet (`audit_logs`).
