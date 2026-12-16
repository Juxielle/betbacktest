# Catalogue des Cas d'Utilisation — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Couverture** : `UC-001` à `UC-046` sur les 11 domaines backend  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Vue d'ensemble des cas d'utilisation

```mermaid
flowchart LR
    V["Visiteur"]
    U["Utilisateur (Free/Starter/Pro/Premium)"]
    A["Admin"]
    SA["Super Admin"]
    SYS["Système / Scheduler / Workers"]

    subgraph D1["Identity & Subscription"]
        UC_ID["UC-001..005 Auth, Profil & RGPD"]
        UC_SUB["UC-006..010 Plans, Checkout, Factures"]
    end

    subgraph D2["Sports & Odds"]
        UC_SP["UC-011..014 Matchs, Cotes & Ingestion"]
    end

    subgraph D3["Bankroll & Simulation"]
        UC_BK["UC-015..019 Portefeuilles, Mises & Ledger"]
        UC_SIM["UC-020..025 Tickets, Validation & Règlement"]
    end

    subgraph D4["Strategy & Backtesting"]
        UC_STR["UC-026..029 Stratégies, Versions & Comparaison"]
        UC_BT["UC-030..034 Backtest Async, Walk-Forward & Exports"]
    end

    subgraph D5["Gamification, Sync & Notifications"]
        UC_GAM["UC-035..038 Challenges, Classements & Badges"]
        UC_SYN["UC-039..041 Sync Mobile Offline & Notifications"]
    end

    subgraph D6["Administration"]
        UC_ADM["UC-042..046 Audit, Re-règlement & Gouvernance"]
    end

    V --> UC_ID
    V --> UC_SUB
    U --> UC_ID
    U --> UC_SUB
    U --> UC_SP
    U --> UC_BK
    U --> UC_SIM
    U --> UC_STR
    U --> UC_BT
    U --> UC_GAM
    U --> UC_SYN
    A --> UC_SP
    A --> UC_GAM
    A --> UC_ADM
    SA --> UC_SUB
    SA --> UC_ADM
    SYS --> UC_SP
    SYS --> UC_SIM
    SYS --> UC_BT
    SYS --> UC_GAM
    SYS --> UC_SYN
```

---

## 2. Domaine `Identity` (`UC-001` à `UC-005`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-001** | S'inscrire sur la plateforme | Visiteur | Email non enregistré, acceptation explicite du disclaimer non-gambling & CGU | 1. Saisit email, mot de passe, nom, langue (`fr`/`en`), devise préférée (`EUR`/`XAF`/`USD`). 2. Valide les CGU/disclaimer. 3. Le système crée le compte (rôle `user`, plan `free`), enregistre le consentement horodaté UTC et envoie l'email de vérification. | Email déjà utilisé (`422`) ; mot de passe trop faible (`422`) ; disclaimer non coché (`422`). |
| **UC-002** | Se connecter & gérer ses sessions | Visiteur, Utilisateur, Admin | Compte actif, non suspendu | 1. Soumet identifiants (+ code 2FA si activé). 2. Le serveur émet un token Sanctum (cookie SPA Web ou Bearer Mobile) et retourne le profil + capacités effectives. | Identifiants invalides (`401`) ; verrouillage anti-brute-force (`429`) ; compte suspendu (`403`). |
| **UC-003** | Réinitialiser son mot de passe | Visiteur | Compte existant | 1. Demande un lien de réinitialisation. 2. Reçoit un jeton à usage unique (TTL 60 min). 3. Définit un nouveau mot de passe ; tous les anciens tokens sont révoqués. | Jeton expiré ou invalide (`422`) ; réponse neutre si email inconnu (anti-énumération). |
| **UC-004** | Configurer son profil et ses préférences | Utilisateur | Authentifié | 1. Met à jour langue (`fr`/`en`), fuseau d'affichage (stockage serveur toujours `UTC`), devise d'affichage par défaut, préférences de notifications. 2. Enregistrement validé. | Locale ou devise non supportée (`422`). |
| **UC-005** | Exercer ses droits RGPD (Export / Suppression) | Utilisateur | Authentifié, confirmation mot de passe | 1. Demande l'export JSON de ses données ou la suppression du compte. 2. En cas de suppression : annulation de l'abonnement actif, révocation des tokens, anonymisation des données personnelles tout en conservant les traces comptables/audit anonymisées. | Abonnement en cours de litige paiement (signalement support). |

---

## 3. Domaine `Subscription` (`UC-006` à `UC-010`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-006** | Consulter les plans et fonctionnalités | Visiteur, Utilisateur | Aucune | 1. Appelle `GET /api/v1/plans`. 2. Consulte les 4 niveaux (`free`, `starter`, `pro`, `premium`), tarifs mensuels/annuels et matrice dynamique lue depuis `plan_features`. | Aucun (cache Redis invalidé à chaque modification Super Admin). |
| **UC-007** | Souscrire ou changer de plan (Upgrade/Downgrade) | Utilisateur | Authentifié | 1. Sélectionne un plan, la périodicité (mensuelle/annuelle) et un code promo optionnel. 2. Le backend crée une session de paiement via `PaymentGatewayInterface`. 3. Après confirmation webhook signée, l'abonnement passe `active` et les nouveaux quotas s'appliquent immédiatement. | Coupon expiré/invalide (`422`) ; paiement refusé (retour état précédent) ; downgrade effectif en fin de période. |
| **UC-008** | Traiter les webhooks PSP (Renouvellement / Échec) | Système (PSP Webhook) | Signature cryptographique webhook valide | 1. Reçoit l'événement (`invoice.paid`, `invoice.payment_failed`, `subscription.deleted`). 2. Vérifie l'idempotence (`provider_event_id`). 3. Met à jour le statut (`active`, `past_due`, `canceled`), génère la facture et notifie l'utilisateur. | Signature invalide (`401`) ; événement déjà traité (`200 OK` no-op) ; passage en période de grâce puis rétrogradation en `free`. |
| **UC-009** | Annuler ou réactiver un abonnement | Utilisateur | Abonnement payant actif | 1. Demande l'annulation (`cancel_at_period_end = true`). 2. Conserve ses droits jusqu'à `current_period_end`. 3. Peut réactiver avant l'échéance. | Déjà sur plan `free` (`422`). |
| **UC-010** | Consulter et télécharger ses factures | Utilisateur | Authentifié | 1. Liste ses factures SaaS. 2. Télécharge le justificatif PDF horodaté mentionnant explicitement « Abonnement logiciel SaaS — Sans argent de pari ». | Facture appartenant à un autre utilisateur (`403`). |

---

## 4. Domaine `Sports` & `Odds` (`UC-011` à `UC-014`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-011** | Parcourir les compétitions, matchs et cotes pré-match | Utilisateur, Visiteur (aperçu) | Données synchronisées en base | 1. Filtre par sport (Football), compétition, date UTC, statut (`scheduled`, `finished`). 2. Consulte les cotes disponibles pour les 9 marchés avec badge `data_origin` et horodatage du snapshot. | Cotes indisponibles → affichage explicite `data_origin = unavailable` (jamais de cote inventée). |
| **UC-012** | Consulter la fiche détaillée d'un match | Utilisateur | Match existant | 1. Consulte équipes, statistiques pré-match (forme, buts marqués/encaissés), historique des cotes et marchés ouverts. 2. Peut ajouter directement une sélection à son coupon de simulation. | Match déjà démarré → bouton de simulation pré-match désactivé. |
| **UC-013** | Ingérer et normaliser les données sportives & résultats | Système (Scheduler), Admin | Connecteur `SportsDataProviderInterface` / `ResultsProviderInterface` configuré | 1. Récupère calendriers, scores mi-temps/fin de match, statuts (`postponed`, `cancelled`, `finished`). 2. Déduplique via clés externes (`external_id`, `provider`). 3. Marque `data_origin` (`verified_historical` ou `live_provider`) et déclenche le règlement des tickets concernés. | Quota API dépassé (backoff exponentiel + alerte admin) ; score incohérent (quarantaine + revue admin). |
| **UC-014** | Capturer et historiser les snapshots de cotes | Système (Scheduler), Admin | Connecteur `OddsProviderInterface` actif | 1. Capture périodiquement les cotes pré-match par marché/sélection. 2. Enregistre un snapshot horodaté UTC immuable (`odds_snapshots`) avec `captured_at < kickoff_at`. | Fournisseur indisponible → marquage `unavailable` ; cotes <= `1.0000` rejetées à la validation. |

---

## 5. Domaine `Bankroll` (`UC-015` à `UC-019`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-015** | Créer un portefeuille virtuel | Utilisateur | Authentifié, quota de portefeuilles non atteint | 1. Définit nom, devise d'affichage (`EUR`, `XAF`, `USD`), capital initial virtuel (`DECIMAL(15,2)` > 0), méthode de mise par défaut et paramètres (ex. fraction Kelly). 2. Le système crée le portefeuille et inscrit l'écriture initiale `initial_capital` dans `portfolio_transactions`. | Quota plan dépassé (`403`) ; capital initial invalide (`422`) ; méthode avancée réservée à un plan supérieur (`403`). |
| **UC-016** | Configurer la méthode de mise d'un portefeuille | Utilisateur | Propriétaire du portefeuille | 1. Choisit parmi `fixed`, `percentage`, `proportional`, `flat`, `fractional_kelly`, `custom` et renseigne ses bornes (mise min/max, plafond % bankroll). 2. Le simulateur calcule automatiquement la mise suggérée à chaque ticket. | Paramètres hors bornes (ex. pourcentage > 100 % ou fraction Kelly <= 0 → `422`). |
| **UC-017** | Consulter le grand livre (`portfolio_transactions`) et les KPI | Utilisateur | Propriétaire du portefeuille | 1. Consulte solde disponible, solde engagé (`locked`), profit net, ROI, Yield, Drawdown, courbe d'équité et historique paginé des transactions. | Portefeuille archivé ou en lecture seule (consultation autorisée, mutation refusée). |
| **UC-018** | Réinitialiser ou archiver un portefeuille virtuel | Utilisateur | Propriétaire, aucun ticket `pending` non réglé (pour réinitialisation) | 1. L'archivage masque le portefeuille des sélections actives sans supprimer le ledger. 2. Une réinitialisation crée une nouvelle saison/session ou un nouveau portefeuille dédié afin de préserver l'immuabilité du ledger historique. | Tickets encore `pending` → blocage ou demande d'archivage uniquement. |
| **UC-019** | Réconcilier l'intégrité d'un portefeuille | Système (Audit Job), Admin | Portefeuille existant | 1. Recalcule la somme algébrique exacte de `portfolio_transactions`. 2. Compare au solde mis en cache (`current_balance`). 3. Lève une alerte critique en cas d'écart > `0.00`. | Écart détecté → gel temporaire du portefeuille + notification `super_admin`. |

---

## 6. Domaine `Simulation` (`UC-020` à `UC-025`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-020** | Composer un brouillon de ticket (simple ou combiné) | Utilisateur | Portefeuille actif, matchs pré-match | 1. Ajoute 1 sélection (`single`) ou N sélections distinctes (`combined`). 2. Le système calcule la cote combinée exacte (`DECIMAL(10,4)`), suggère la mise selon la méthode du portefeuille et affiche le gain potentiel virtuel. 3. Peut sauvegarder en `draft`. | Deux sélections mutuellement exclusives sur le même match (`422`) ; match déjà commencé (`422`). |
| **UC-021** | Valider un ticket de simulation pré-match | Utilisateur | `server_received_at < match.kickoff_at` pour chaque sélection, solde suffisant, clé d'idempotence fournie | 1. Ouvre une transaction SQL avec verrou `SELECT ... FOR UPDATE` sur le portefeuille. 2. Vérifie la clé d'idempotence, le pré-match strict et fige l'`odds_snapshot_id` immuable. 3. Débite la mise (`stake_lock`), passe le ticket en `validated` puis `pending`. | Doublon idempotence (retourne le ticket existant `200`) ; solde insuffisant (`422`) ; coup d'envoi dépassé (`422` → `expired`). |
| **UC-022** | Annuler un ticket avant coup d'envoi | Utilisateur | Ticket en `draft` ou `pending` avant le cutoff d'annulation pré-match configuré | 1. Demande l'annulation. 2. En transaction SQL : crédite `stake_release` au ledger et passe le ticket à `cancelled`. | Au moins un match déjà démarré (`422`). |
| **UC-023** | Régler automatiquement un ticket après résultat officiel | Système (Settlement Engine) | Résultat officiel final du/des match(s) ingéré | 1. Évalue chaque sélection via `MarketRuleInterface` (`won`, `lost`, `void`). 2. Applique les règles simples/combinées (cote `1.0000` pour `void`, tout `void` → `refunded`, un `lost` → `lost`). 3. Écrit la transaction ledger (`virtual_win`, `virtual_loss`, `virtual_refund`), enregistre `ticket_settlements` et notifie l'utilisateur. | Match reporté au-delà de la fenêtre → sélection `void` ; résultat manquant → reste `pending`. |
| **UC-024** | Consulter l'historique et le détail des tickets | Utilisateur | Authentifié | 1. Filtre ses tickets par portefeuille, statut, marché, compétition, période. 2. Inspecte chaque sélection, sa cote figée, le score final et l'impact ledger. | Aucun. |
| **UC-025** | Re-régler un ticket suite à correction officielle | Admin | Résultat officiel corrigé après premier règlement | 1. Saisit le motif obligatoire et déclenche le re-règlement. 2. Le système génère les écritures ledger compensatoires (`admin_adjustment` / nouveau settlement), incrémente la version dans `ticket_settlements` et journalise dans `audit_logs`. | Motif vide (`422`) ; portefeuille challenge clos (règle spécifique de gel de classement). |

---

## 7. Domaine `Strategy` (`UC-026` à `UC-029`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-026** | Créer une stratégie structurée (`AND`/`OR`) | Utilisateur | Quota de stratégies du plan non atteint | 1. Renseigne métadonnées (nom, sport, marchés ciblés, méthode de mise). 2. Construit des groupes logiques (`strategy_condition_groups`) et conditions typées (`strategy_conditions` avec `eq`, `neq`, `gt`, `lt`, `gte`, `lte`, `between`, `contains`). 3. Le validateur vérifie le schéma AST (zéro SQL/code libre) et crée la version `v1`. | Opérateur incompatible avec le type de métrique (`422`) ; quota atteint (`403`). |
| **UC-027** | Modifier et versionner une stratégie | Utilisateur | Propriétaire de la stratégie | 1. Édite les conditions ou paramètres de mise. 2. Si la stratégie a déjà été backtestée, le système crée automatiquement une nouvelle version immuable (`v2`) afin de préserver la reproductibilité des anciens backtests. | Tentative de modifier une version verrouillée en cours d'exécution (création automatique d'un brouillon de version suivante). |
| **UC-028** | Dupliquer ou archiver une stratégie | Utilisateur | Propriétaire | 1. Duplique une stratégie (et ses groupes/conditions) dans les limites de quota, ou l'archive. | Quota atteint lors de la duplication (`403`). |
| **UC-029** | Comparer plusieurs stratégies côte à côte | Utilisateur (`pro`, `premium`) | Plan incluant `strategy_comparison`, ≥ 2 stratégies backtestées | 1. Sélectionne 2 à 5 stratégies/runs. 2. Visualise tableau comparatif (Yield, ROI, Drawdown, Win Rate, nombre de paris, stabilité *out-of-sample*) avec alertes explicites si les périodes ou tailles d'échantillon diffèrent. | Plan insuffisant (`403`) ; comparaison sur échantillons hétérogènes → bandeau d'avertissement méthodologique obligatoire. |

---

## 8. Domaine `Backtesting` (`UC-030` à `UC-034`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-030** | Lancer un backtest historique asynchrone | Utilisateur | Stratégie valide, quota mensuel non atteint, période dans la profondeur autorisée du plan | 1. Choisit période, compétitions, capital initial virtuel, méthode de mise, options anti-biais (split *train/validation* ou *walk-forward*). 2. Le serveur fige un snapshot immuable de la stratégie, crée un `backtest_run` (`queued`) et dispatche le job Redis. | Quota atteint (`403`) ; période sans données historiques (`422` ou avertissement explicite). |
| **UC-031** | Suivre l'avancement ou annuler un backtest | Utilisateur | Propriétaire du `backtest_run` | 1. Suit la progression (`progress_pct`, statut `queued`/`running`) via polling ou WebSocket/SSE. 2. Peut annuler tant que non terminé (`cancelled`). | Job déjà terminé (`409 Conflict`). |
| **UC-032** | Exécuter le moteur chronologique anti-biais | Système (Queue Worker) | Job `RunBacktestJob` dépilé | 1. Charge les matchs chronologiquement avec reconstruction *point-in-time* et cotes strictement pré-match (`snapshot_at < kickoff_at`). 2. Simule chaque mise, calcule les KPI, la courbe d'équité, les ventilations et les diagnostics (taille d'échantillon, données manquantes, overfitting). 3. Marque `completed` et notifie l'utilisateur. | Erreur technique ou timeout → statut `failed`, remboursement du quota consommé, log structuré et notification. |
| **UC-033** | Analyser un rapport de backtest et ses alertes qualité | Utilisateur | Backtest `completed` | 1. Consulte KPI globaux, courbe d'équité & drawdown, performance *in-sample* vs *out-of-sample*, ventilations (compétition, marché, tranches de cotes, mois) et liste des paris simulés. 2. Lit les avertissements (`min_sample_size`, cotes manquantes, `data_origin`). | Aucun. |
| **UC-034** | Exporter un rapport de backtest (CSV / PDF) | Utilisateur (`starter` CSV, `pro`/`premium` CSV+PDF) | Backtest `completed`, droit export inclus | 1. Génère l'export contenant les métadonnées de reproductibilité (ID run, version stratégie, plage dates, `data_origin`, disclaimer légal). 2. Télécharge le fichier. | Plan insuffisant (`403`). |

---

## 9. Domaine `Gamification` (`UC-035` à `UC-038`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-035** | Rejoindre un challenge hebdomadaire ou mensuel | Utilisateur | Authentifié, période d'inscription ouverte | 1. S'inscrit au challenge. 2. Le système provisionne automatiquement un **portefeuille challenge standardisé** (ex. `1000.00` virtuel identique pour tous, règles et période identiques). | Déjà inscrit (`409`) ; période close (`422`). |
| **UC-036** | Consulter un classement de challenge | Utilisateur, Visiteur (public) | Challenge actif ou terminé | 1. Affiche les participants éligibles (ayant atteint le seuil minimal de paris réglés anti-chance) triés selon le critère officiel (ROI / Yield / Drawdown). 2. Affiche sa propre position même si sous le seuil (avec mention « Non encore qualifié »). | Aucun participant qualifié → affichage de l'état d'attente. |
| **UC-037** | Débloquer badges, XP et niveaux pédagogiques | Système (Event Listeners) | Événement métier validé (ex. 1er backtest, 30 paris réglés, respect d'un drawdown < 15 %) | 1. Évalue les règles d'attribution. 2. Crédite l'XP, met à jour le niveau et attribue le badge de façon idempotente. 3. Envoie une notification in-app/push. | Badge déjà acquis (no-op). |
| **UC-038** | Créer et administrer les challenges | Admin | Rôle `admin` ou `super_admin` | 1. Configure nom, dates début/fin UTC, capital virtuel standard, compétitions/marchés autorisés, seuil minimal de paris et critère de classement. 2. Publie et clôture le challenge. | Dates incohérentes (`422`) ; modification des règles après démarrage bloquée (équité). |

---

## 10. Domaine `Synchronization` & Notifications (`UC-039` à `UC-041`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-039** | Préparer des brouillons hors ligne sur mobile | Utilisateur (Mobile Flutter) | Données de référence synchronisées en cache Drift SQLite | 1. Consulte ses portefeuilles, matchs en cache et compose des tickets ou stratégies hors connexion. 2. Les mutations sont stockées localement dans une file `outbox` avec `client_uuid` et `idempotency_key`. | Tentative de marquer un ticket comme « définitivement validé » hors ligne impossible (statut local `pending_sync` obligatoire). |
| **UC-040** | Synchroniser la file mobile avec le serveur | Utilisateur (Mobile), Système | Retour connectivité réseau, token Sanctum valide | 1. Envoie le lot d'opérations vers `/api/v1/sync/push` puis récupère le delta `/api/v1/sync/pull`. 2. Le serveur valide chaque ticket selon l'horloge serveur (`server_received_at < kickoff_at`), le solde et les cotes courantes. 3. Retourne les statuts acceptés/rejetés/conflits ; le mobile réconcilie Drift. | Match déjà démarré → rejet serveur (`expired`) + notification ; écart de cote au-delà de la tolérance utilisateur → conflit explicite ; clé déjà traitée → idempotent. |
| **UC-041** | Recevoir et gérer ses notifications | Utilisateur, Système | Préférences configurées | 1. Un événement métier (ticket réglé, backtest terminé/échoué, conflit sync, challenge, facturation) déclenche une Laravel Notification. 2. Routage vers In-App (DB), Email et/ou Push FCM selon préférences et *quiet hours*. 3. L'utilisateur consulte et marque comme lu. | Jeton FCM expiré → nettoyage automatique du device token. |

---

## 11. Domaine `Administration` (`UC-042` à `UC-046`)

| ID | Nom du cas d'utilisation | Acteurs | Préconditions | Flux principal | Flux alternatifs / Exceptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-042** | Superviser la santé plateforme et les queues Redis | Admin, Super Admin | Authentifié avec rôle `admin`+ | 1. Visualise métriques clés : utilisateurs actifs, backtests en cours/échoués, état des fournisseurs de données, taux d'erreur sync, alertes réconciliation ledger. | Relance ou annulation manuelle d'un job bloqué (journalisé). |
| **UC-043** | Administrer les utilisateurs et modérer les comptes | Admin, Super Admin | Rôle `admin`+ | 1. Recherche utilisateur, consulte ses quotas, abonnements, tickets et historique de sync. 2. Peut suspendre/réactiver un compte avec motif obligatoire. | Un `admin` ne peut pas suspendre un `super_admin` (`403`). |
| **UC-044** | Configurer les plans, fonctionnalités et coupons | Super Admin | Rôle `super_admin` | 1. Crée/édite les entrées `plans`, `plan_features`, tarifs mensuels/annuels, durées d'essai et coupons promotionnels. 2. Invalide le cache des capacités et journalise le diff dans `audit_logs`. | Suppression d'un plan ayant des abonnés actifs interdite (archivage / `is_active = false` uniquement). |
| **UC-045** | Gérer les rôles `admin` et la configuration des connecteurs | Super Admin | Rôle `super_admin` | 1. Attribue ou révoque le rôle `admin`. 2. Active/configure les connecteurs sportifs, cotes et PSP. 3. Journalise chaque modification. | Auto-révocation du dernier `super_admin` interdite (`422`). |
| **UC-046** | Consulter et exporter le journal d'audit immuable | Admin (lecture), Super Admin | Rôle `admin`+ | 1. Filtre `audit_logs` par acteur, domaine, ressource, action, plage horaire UTC. 2. Exporte les preuves d'audit en cas de contrôle ou incident. | Toute tentative de modification/suppression d'un log est techniquement bloquée. |
