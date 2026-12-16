# Protection des Données, Conformité RGPD & Cadre Réglementaire — BETLAB

> **Périmètre** : Gouvernance des données personnelles, conformité **RGPD** (Union Européenne), cadre réglementaire gabonais (Loi n°001/2011 / APDPVP) et international, mentions légales de **plateforme strictement virtuelle sans argent réel**, sécurité des paiements SaaS (zéro stockage PCI) et politique de chiffrement et rétention.

---

## 1. Positionnement légal impératif : Plateforme 100 % Virtuelle (Non-Gambling)

**BETLAB n'est pas un opérateur de jeux d'argent ni un bookmaker.**

- **RG-DATA-001 (Absence totale d'argent réel dans les simulations)** : Tous les portefeuilles (`portfolios`), soldes, mises, cotes verrouillées, gains/pertes simulés et classements de challenges sont strictement **virtuels, pédagogiques et analytiques**. Aucun crédit virtuel ne peut être acheté, vendu, échangé ni retiré en monnaie réelle.
- **RG-DATA-002 (Consentement explicite à l'inscription)** : L'inscription requiert la case explicite `acknowledge_virtual_only: true`, horodatée et conservée dans `user_consents` avec la version des CGU.
- **RG-DATA-003 (Mentions permanentes)** : Un bandeau discret mais permanent sur le Web SPA et l'application mobile rappelle la nature virtuelle et analytique de l'outil ainsi que la provenance explicite des données (`data_origin`).
- **Distinction facturation SaaS** : Les seuls paiements réels traités concernent l'**abonnement logiciel SaaS** (plans `starter`, `pro`, `premium`) donnant accès à des capacités de calcul et d'analyse avancées.

---

## 2. Conformité RGPD et réglementation Gabon / Internationale

BETLAB applique par défaut les standards les plus exigeants (RGPD UE 2016/679 + Loi gabonaise n°001/2011 relative à la protection des données à caractère personnel supervisée par l'APDPVP) à l'ensemble de sa base internationale.

### 2.1 Base légale et minimisation des données

| Catégorie de données | Finalité | Base légale |
| :--- | :--- | :--- |
| Identité minimale (`name`, `email`, mot de passe haché) | Création et sécurité du compte | Exécution du contrat (CGU) |
| Préférences (`locale`, `timezone`, `odds_format`) | Personnalisation UX | Exécution du contrat |
| Données de simulation (portefeuilles, tickets, stratégies, backtests) | Fourniture du service SaaS | Exécution du contrat |
| Métadonnées appareils (`device_uuid`, `platform`, `push_token`) | Sécurité sessions & synchro offline | Exécution du contrat / Intérêt légitime |
| Facturation SaaS (`invoices`, identifiant client passerelle) | Obligations comptables et fiscales | Obligation légale |
| Journaux sécurité & `audit_logs` (IP, `user_agent`, actions) | Prévention fraude et sécurité | Intérêt légitime / Obligation légale |
| Communications marketing / newsletter | Envoi d'actualités produit | Consentement explicite opt-in révocable |

### 2.2 Droits des personnes concernées

1. **Droit d'accès et de portabilité (Export RGPD)** :
   - L'utilisateur peut déclencher un export complet de ses données personnelles et analytiques (JSON + CSV structurés) via son espace profil.
   - L'archive chiffrée est générée en tâche de fond et accessible par lien signé expirant sous 24 heures.
2. **Droit de rectification** : Modification directe via `PATCH /api/v1/profile` et `PATCH /api/v1/preferences`.
3. **Droit à l'effacement / Anonymisation préservant l'intégrité comptable et d'audit** :
   - Lorsqu'un utilisateur demande la suppression de son compte (`DELETE /api/v1/profile`), le système exécute un protocole d'**anonymisation irréversible** (délai de rétractation optionnel de 7 jours ou exécution immédiate après confirmation mot de passe) :
     - Suppression de toutes les sessions actives, tokens Sanctum, `user_devices` et `push_token`.
     - Remplacement irréversible des PII dans `users` : `name = "Utilisateur anonymisé"`, `email = "anon_<uuid>@deleted.betlab.invalid"`, suppression avatar et bio.
     - Conservation strictement anonymisée (sans PII) des factures SaaS (obligation fiscale légale) et des entrées `audit_logs` / `portfolio_transactions` nécessaires à l'intégrité référentielle et à la sécurité système.
4. **Gestion des consentements** : Historique versionné dans `user_consents` (`consent_type`, `version`, `accepted_at`, `ip_hash`, `revoked_at`).

---

## 3. Sécurité des paiements SaaS — Zéro stockage PCI-DSS

- **RG-DATA-004 (Zéro donnée bancaire sur les serveurs BETLAB)** : Les numéros de carte bancaire (PAN), cryptogrammes (CVV), dates d'expiration et codes PIN Mobile Money **ne transitent jamais** par l'API Laravel ni par la base de données BETLAB.
- Toute saisie de paiement s'effectue directement via les interfaces hébergées ou SDK tokenisés des prestataires certifiés PCI-DSS Niveau 1 (Stripe Checkout / Elements, Flutterwave, opérateurs Mobile Money locaux via `PaymentGatewayInterface`).
- BETLAB stocke exclusivement des références opaques : `provider_customer_id`, `provider_subscription_id`, `payment_method_brand` (ex. `"visa"`, `"airtel_money"`), `last4` et statut de facture.

---

## 4. Chiffrement en transit et au repos

| Couche | Mécanisme de chiffrement | Notes opérationnelles |
| :--- | :--- | :--- |
| **Transit Client ↔ API** | TLS 1.3 obligatoire + HSTS | Certificats renouvelés automatiquement (ACME/Let's Encrypt ou ACM) |
| **Transit API ↔ DB / Redis** | TLS interne sur réseau privé isolé (VPC) | Aucun port DB ou Redis exposé publiquement |
| **Base de données au repos** | Chiffrement disque AES-256 (infrastructure managées) | Chiffrement applicatif AES-256-GCM supplémentaire pour secrets fournisseurs |
| **Sauvegardes (Backups)** | Archives SQL chiffrées AES-256 avant envoi S3/Object Storage | Tests de restauration trimestriels vérifiés |
| **Exports PDF / CSV** | Stockage bucket privé chiffré + URLs pré-signées (TTL 15 min) | Suppression automatique après 7 jours |
| **Mobile Flutter — Tokens** | `flutter_secure_storage` (Android Keystore / iOS Keychain) | Jamais dans `SharedPreferences` ni SQLite en clair |
| **Mobile Flutter — Cache Drift** | SQLite local scopé par utilisateur | Nettoyage complet (`purgeLocalUserData()`) à la déconnexion ou révocation appareil |

---

## 5. Politique de rétention et purge automatisée

Un job planifié quotidien (`PruneExpiredDataJob`) applique strictement le calendrier de rétention suivant :

| Type de donnée | Durée de rétention active | Action à échéance |
| :--- | :--- | :--- |
| Comptes actifs & simulations | Durée de vie du compte | Anonymisation sur demande ou après 3 ans d'inactivité (après 2 relances e-mail) |
| Clés d'idempotence (`idempotency_keys`) | 24 heures (7 jours pour `/sync`) | Suppression définitive (`DELETE`) |
| Jetons de réinitialisation mot de passe | 30 minutes | Suppression immédiate après usage ou expiration |
| Sessions expirées & tokens révoqués | 30 jours | Purge automatique |
| Journaux techniques applicatifs | 90 jours | Rotation et suppression |
| Journaux d'audit sécurité (`audit_logs`) | 24 mois (archivage froid chiffré jusqu'à 5 ans) | Anonymisation IP puis archivage |
| Journaux d'ingestion providers (`provider_sync_logs`) | 180 jours | Agrégation métriques + purge détails bruts |
| Factures SaaS (`invoices`) | 10 ans (obligations comptables/fiscales) | Conservation légale anonymisée si compte supprimé |
| Snapshots de cotes (`odds_snapshots`) | Illimitée (patrimoine quantitatif non personnel) | Partitionnement temporel / archivage optimisé |

---

## 6. Références croisées

- [Politique de sécurité applicative](./politique-securite.md)
- [Gestion des sessions Web et appareils mobiles](./gestion-sessions.md)
- [Workflow d'inscription utilisateur](../workflows/inscription-utilisateur.md)
- [Workflow de souscription d'abonnement](../workflows/souscription-abonnement.md)
