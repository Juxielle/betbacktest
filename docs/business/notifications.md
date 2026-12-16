# Système de Notifications — BETLAB

> **Statut** : Référentiel métier canonique (v1.0)  
> **Domaine** : Transverse (`Identity`, `Simulation`, `Backtesting`, `Synchronization`, `Gamification`, `Subscription`, `Administration`)  
> **Règles liées** : `RG-006`, `RG-007`, `RG-012`  
> **Dernière mise à jour** : 2026-12-15

---

## 1. Architecture événementielle des notifications

BETLAB s'appuie sur le système natif **Laravel Notifications** couplé aux **Files d'attente Redis** (`notifications` queue) afin qu'aucun envoi d'email ou de notification push mobile ne ralentisse les requêtes HTTP critiques.

### Canaux supportés
1. **`database` (In-App)** : Persisté dans la table `notifications` (UUID), consultable en temps réel sur le Web (React) et sur Mobile (Flutter, avec mise en cache Drift pour consultation hors ligne).
2. **`mail` (Email transactionnel)** : Envoi via SMTP/SES/Postmark/Resend avec templates localisés (`fr`/`en`) reprenant le nom de marque depuis `config/betlab.php`.
3. **`push` (Mobile Push FCM-ready)** : Envoi vers **Firebase Cloud Messaging (FCM)** pour Android et iOS (via jetons d'appareils stockés dans `user_device_tokens`), conçu derrière une interface découplée `PushNotificationChannel`.

---

## 2. Catalogue complet des événements notifiables

| Catégorie | Clé événement (`type`) | Déclencheur | In-App (Défaut) | Email (Défaut) | Push FCM (Défaut) | Désactivable ? |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **Simulation** | `ticket.settled` | Ticket passé à `won`, `lost` ou `refunded` | ✅ | ❌ *(opt-in)* | ✅ | Oui (Email/Push) |
| **Simulation** | `ticket.resettled_admin` | Re-règlement administratif avec ajustement ledger | ✅ | ✅ | ✅ | Non (In-App/Email) |
| **Backtesting** | `backtest.completed` | Job `RunBacktestJob` passé à `completed` | ✅ | ❌ *(opt-in)* | ✅ | Oui (Email/Push) |
| **Backtesting** | `backtest.failed` | Échec technique d'un backtest (quota remboursé) | ✅ | ✅ | ✅ | Oui (Email/Push) |
| **Synchronisation** | `sync.ticket_expired` | Ticket mobile `pending_sync` rejeté (coup d'envoi dépassé) | ✅ | ❌ | ✅ | Non (In-App) |
| **Synchronisation** | `sync.odds_conflict` | Ticket mobile en conflit de variation de cote au push | ✅ | ❌ | ✅ | Non (In-App) |
| **Gamification** | `challenge.started` | Démarrage d'un challenge auquel l'utilisateur est inscrit | ✅ | ❌ | ✅ | Oui |
| **Gamification** | `challenge.finalized` | Clôture et publication du classement final d'un challenge | ✅ | ✅ | ✅ | Oui |
| **Gamification** | `gamification.badge_unlocked` | Déblocage d'un badge ou passage de niveau | ✅ | ❌ | ✅ | Oui |
| **Abonnement** | `subscription.activated` | Confirmation d'activation / upgrade d'abonnement | ✅ | ✅ | ❌ | Non (légal/facturation) |
| **Abonnement** | `subscription.trial_ending` | Rappel J-2 avant fin de période d'essai | ✅ | ✅ | ✅ | Non (légal/transparence) |
| **Abonnement** | `subscription.payment_failed` | Échec de renouvellement (`past_due`, période de grâce) | ✅ | ✅ | ✅ | Non (critique compte) |
| **Abonnement** | `subscription.downgraded` | Passage effectif au plan `free` en fin de période/grâce | ✅ | ✅ | ❌ | Non |
| **Sécurité / Système** | `security.password_changed` | Changement de mot de passe ou révocation de sessions | ✅ | ✅ | ❌ | Non (sécurité) |
| **Sécurité / Système** | `system.alert` | Maintenance planifiée ou incident fournisseur majeur | ✅ | ❌ *(si critique: ✅)* | ❌ | Non (In-App) |

---

## 3. Préférences utilisateur, Quiet Hours et Throttling

### 3.1 Matrice des préférences (`notification_preferences`)
Chaque utilisateur configure ses préférences par catégorie et par canal depuis Web ou Mobile (`PATCH /api/v1/me/notification-preferences`) :
- Interrupteurs par catégorie (`simulation`, `backtesting`, `gamification`, `sync`) et par canal (`in_app`, `email`, `push`).
- Les notifications de **sécurité**, de **facturation légale** et les **re-règlements comptables** ne peuvent jamais être désactivées sur les canaux critiques (In-App / Email).

### 3.2 Heures silencieuses (*Quiet Hours*)
- L'utilisateur peut définir une plage silencieuse dans son fuseau d'affichage (ex. `22:00` → `07:30`).
- Pendant cette plage, les notifications Push FCM non critiques (règlements de tickets nocturnes, badges, backtests) sont soit mises en file silencieuse jusqu'à la fin de la plage, soit délivrées sans son (`silent_delivery`). Les notifications In-App restent disponibles dès ouverture de l'application.

### 3.3 Regroupement et anti-saturation (*Throttling*)
- Si 10 tickets d'un même utilisateur sont réglés simultanément à la fin d'une journée de championnat (ex. samedi 22h50 UTC), le service applique une fenêtre de regroupement courte (ex. 30 à 60 secondes) pour envoyer **une notification Push agrégée** (*« 10 tickets réglés : 7 gagnés, 3 perdus — Profit net +142,50 EUR »*) tout en conservant le détail individuel dans l'historique In-App.

---

## 4. Localisation (`fr` / `en`) et format de payload

- Chaque notification est rendue dans la langue préférée du destinataire (`user.locale`, repli sur `config('betlab.default_locale') = 'fr'`).
- Les dates affichées dans les emails indiquent explicitement le fuseau horaire (ou `UTC`).
- Structure JSON standardisée d'une notification In-App / Push (`data`) :

```json
{
  "id": "9d8a1c30-4f2b-4c9e-a123-456789abcdef",
  "type": "backtest.completed",
  "category": "backtesting",
  "title": "Backtest terminé : Value Over 2.5",
  "body": "144 paris décidés — Yield +6,42 % — Max Drawdown 11,30 %.",
  "action_url": "/backtests/7b12c4e0-...",
  "deep_link": "betlab://backtests/7b12c4e0-...",
  "metadata": {
    "backtest_run_id": "7b12c4e0-...",
    "strategy_id": "3a91e8f0-...",
    "decided_bets": 144,
    "yield_pct": "6.4200"
  },
  "read_at": null,
  "created_at": "2026-12-15T18:30:00Z"
}
```
