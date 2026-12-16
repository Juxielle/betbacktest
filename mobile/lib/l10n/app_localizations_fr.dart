// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for French (`fr`).
class AppLocalizationsFr extends AppLocalizations {
  AppLocalizationsFr([String locale = 'fr']) : super(locale);

  @override
  String get appTitle => 'BETLAB';

  @override
  String get virtualDisclaimer =>
      'Simulation virtuelle uniquement — Aucun argent réel.';

  @override
  String get navHome => 'Accueil';

  @override
  String get navMatches => 'Matchs';

  @override
  String get navSimulate => 'Simuler';

  @override
  String get navStrategies => 'Stratégies';

  @override
  String get navProfile => 'Profil';

  @override
  String get offlineBanner =>
      'Mode hors ligne actif — vos brouillons seront synchronisés dès le retour du réseau.';
}
