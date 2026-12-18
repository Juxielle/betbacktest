import 'package:flutter/foundation.dart' show kIsWeb;

class AppConfig {
  static const String appName = String.fromEnvironment(
    'BETLAB_APP_NAME',
    defaultValue: 'BETLAB',
  );

  static const String apiBaseUrl = String.fromEnvironment(
    'BETLAB_API_BASE_URL',
    defaultValue: kIsWeb
        ? 'http://127.0.0.1:8000/api/v1'
        : 'http://10.0.2.2:8000/api/v1',
  );

  static const bool virtualOnly = true;
  static const List<String> supportedLocales = ['fr', 'en'];
  static const List<String> supportedCurrencies = ['EUR', 'XAF', 'USD'];
}
