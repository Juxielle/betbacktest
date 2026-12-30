import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:betlab_mobile/features/profile/presentation/secondary_hub_screen.dart';

class _OfflineAdapter implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) {
    throw DioException(requestOptions: options, message: 'Offline');
  }
}

void main() {
  testWidgets(
    'SecondaryHubScreen handles offline mode gracefully without crashing',
    (WidgetTester tester) async {
      final dio = Dio()..httpClientAdapter = _OfflineAdapter();
      await tester.pumpWidget(
        MaterialApp(home: SecondaryHubScreen(api: dio)),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Mode hors ligne'), findsOneWidget);
      expect(find.textContaining('Offre active'), findsOneWidget);
    },
  );
}
