import 'dart:convert';
import 'package:betlab_mobile/lab_store.dart';
import 'package:betlab_mobile/main.dart';
import 'package:betlab_mobile/results.dart';
import 'package:betlab_mobile/training.dart';
import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

final ticket = <String, dynamic>{
  'uuid': '12345678-9012',
  'portfolio_name': 'Compte',
  'total_odds': '2.00',
  'status': 'won',
  'currency': 'EUR',
  'payout': '20',
  'stake': '10',
  'created_at': '2026-01-01 12:00:00',
  'selections': jsonEncode([
    {
      'label': 'Porto – Braga',
      'training': true,
      'selection': '1',
      'locked_odds': '2',
      'verdict': 'won',
      'actual_score': {'home_score': 1, 'away_score': 0},
    },
  ]),
};

void main() {
  test('La source choisie prime sur la moyenne et les estimations', () {
    final quotes = prices(
      {
        'odds': [
          for (final source in [
            'Bet365',
            'Betbrain · moyenne',
            'Estimation BETLAB',
          ])
            <String, dynamic>{'selection': '1', 'provider': source},
          <String, dynamic>{'selection': 'X', 'provider': 'Betbrain · moyenne'},
          <String, dynamic>{
            'selection': 'BTTS',
            'provider': 'Estimation BETLAB',
          },
        ],
      },
      'Bet365',
      false,
    );
    expect(
      {for (final q in quotes) q['selection']: q['provider']},
      {'1': 'Bet365', 'X': 'Betbrain · moyenne', 'BTTS': 'Estimation BETLAB'},
    );
  });
  testWidgets('Téléphone · sélection, création, suppression puis score réel', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final db = LabDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    final store = LabStore(db)..owner = 'abc';
    final calls = <Json>[];
    store.api.interceptors.add(
      InterceptorsWrapper(
        onRequest: (r, h) {
          dynamic data;
          switch (r.path) {
            case '/sync/pull':
              data = {
                'portfolios': [
                  {
                    'uuid': 'wallet',
                    'name': 'Compte',
                    'currency': 'EUR',
                    'available_balance': '500',
                  },
                ],
              };
            case '/training/competitions':
              data = [
                {
                  'id': 'Europa_League',
                  'name': 'Ligue Europa',
                  'seasons': ['2025-2026'],
                },
              ];
            case '/training':
              expect(r.queryParameters['day'], 1);
              data = {
                'total': 271,
                'days': [
                  {'day': 1, 'label': 'Phase de ligue · J1'},
                ],
                'matches': [
                  {
                    'uuid': 'm',
                    'home': 'Porto',
                    'away': 'Braga',
                    'day': 1,
                    'round_label': 'Phase de ligue · J1',
                    'kickoff_at': '2026-01-01 10:00:00',
                    'odds': [
                      for (final code in ['1', 'X', '2'])
                        {
                          'selection': code,
                          'odds': '2',
                          'uuid': code,
                          'provider': 'Bet365 · ouverture',
                        },
                    ],
                  },
                ],
              };
            case '/sync':
              final mutation = r.data['mutations'].single as Json;
              calls.add(mutation);
              data = {
                'results': [
                  {
                    'client_mutation_id': mutation['client_mutation_id'],
                    'status': 'accepted',
                    'ticket': ticket,
                  },
                ],
              };
            default:
              fail(r.path);
          }
          h.resolve(Response(requestOptions: r, data: {'data': data}));
        },
      ),
    );
    await tester.pumpWidget(BetlabMobileApp(store: store));
    await tester.pumpAndSettle();
    Future<void> tap(Finder f) async {
      await tester.ensureVisible(f);
      await tester.tap(f);
      await tester.pumpAndSettle();
    }

    await tap(find.text('Matchs').last);
    expect(find.text('Phase de ligue · J1'), findsOneWidget);
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Nouveau ticket'),
          )
          .onPressed,
      isNull,
    );
    for (var i = 0; i < 2; i++) {
      expect(
        tester.widget<ChoiceChip>(find.byType(ChoiceChip).first).selected,
        false,
      );
      await tap(find.byType(ChoiceChip).first);
      await tap(find.text('Nouveau ticket · 1'));
      expect(find.text('Ticket 1 · Simple'), findsOneWidget);
      expect(find.text('Porto – Braga'), findsNothing);
      if (i == 0) {
        await tap(find.byTooltip('Supprimer le ticket 1'));
        expect(find.text('Ticket 1 · Simple'), findsNothing);
        await tap(find.text('Sélectionner des matchs'));
      }
    }
    await tap(find.widgetWithText(FilledButton, 'Simuler'));
    expect(calls.single['training'], true);
    expect(calls.single['instant'], true);
    expect(calls.single['selections'], ['1']);
    expect(find.text('Score réel'), findsOneWidget);
    expect(find.text('1 – 0'), findsOneWidget);
  });

  testWidgets(
    'Historique · deux colonnes sur tablette et filtre de simulation',
    (tester) async {
      final api = Dio();
      final filters = <Json>[];
      api.interceptors.add(
        InterceptorsWrapper(
          onRequest: (r, h) {
            filters.add(r.queryParameters);
            h.resolve(
              Response(
                requestOptions: r,
                data: {
                  'data': {
                    'data': [
                      ticket,
                      {...ticket, 'uuid': 'abcdef99'},
                    ],
                    'simulations': [
                      {
                        'started_at': ticket['created_at'],
                        'simulation_id': 'abc12345',
                        'ticket_count': 2,
                      },
                    ],
                    'total': 2,
                    'last_page': 1,
                  },
                },
              ),
            );
          },
        ),
      );
      await tester.pumpWidget(MaterialApp(home: History(api: api)));
      await tester.pumpAndSettle();
      final cards = find.byType(Card);
      expect(
        tester.getTopLeft(cards.first).dy,
        tester.getTopLeft(cards.last).dy,
      );
      expect(find.text('Score réel'), findsNothing);
      await tester.tap(find.text('Toutes les simulations'));
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining('abc123').last);
      await tester.pumpAndSettle();
      expect(filters.last['simulation_id'], 'abc12345');
      await tester.tap(find.text('1 match').first);
      await tester.pumpAndSettle();
      expect(find.text('Score réel'), findsOneWidget);
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpAndSettle();
      expect(
        tester.getTopLeft(cards.first).dy,
        lessThan(tester.getTopLeft(cards.last).dy),
      );
    },
  );
}
