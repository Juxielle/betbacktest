import 'package:betlab_mobile/core/config/app_config.dart';
import 'package:betlab_mobile/main.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('BETLAB mobile bootstrap renders 5 bottom navigation items and virtual badge', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: BetlabMobileApp()));

    expect(find.text(AppConfig.appName), findsOneWidget);
    expect(find.text('SIMULATION VIRTUELLE'), findsOneWidget);
    expect(find.text('Accueil'), findsNWidgets(2));
    expect(find.text('Matchs'), findsOneWidget);
    expect(find.text('Simuler'), findsOneWidget);
    expect(find.text('Stratégies'), findsOneWidget);
    expect(find.text('Profil'), findsOneWidget);
    expect(AppConfig.virtualOnly, isTrue);
  });
}
