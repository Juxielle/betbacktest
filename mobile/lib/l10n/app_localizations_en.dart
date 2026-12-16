// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'BETLAB';

  @override
  String get virtualDisclaimer => 'Virtual simulation only — No real money.';

  @override
  String get navHome => 'Home';

  @override
  String get navMatches => 'Matches';

  @override
  String get navSimulate => 'Simulate';

  @override
  String get navStrategies => 'Strategies';

  @override
  String get navProfile => 'Profile';

  @override
  String get offlineBanner =>
      'Offline mode active — your drafts will sync once connectivity returns.';
}
