import 'package:betlab_mobile/lab_store.dart';
import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Offline simulations keep their tickets grouped by launch', () async {
    final db = LabDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    final store = LabStore(db)..owner = 'a';
    for (final batch in ['first', 'first', 'second']) {
      await db.enqueue(
        'a',
        'p',
        '10',
        ['one', 'two'],
        batch: batch,
        instant: true,
      );
    }
    final sizes = <int>[];
    store.api.interceptors.add(
      InterceptorsWrapper(
        onRequest: (request, handler) {
          final results = <Json>[];
          if (request.method == 'POST') {
            final items = request.data['mutations'] as List;
            sizes.add(items.length);
            for (final item in items) {
              expect(item['instant'], true);
              expect(item['batch'], request.headers['Idempotency-Key']);
              results.add({
                'client_mutation_id': item['client_mutation_id'],
                'status': 'accepted',
              });
            }
          }
          handler.resolve(
            Response(
              requestOptions: request,
              data: {
                'data': {'results': results},
              },
            ),
          );
        },
      ),
    );
    await store.sync();
    expect(sizes, [2, 1]);
    expect(await db.queue('a'), isEmpty);
  });

  test(
    'A retry keeps its mutation id and never sends another account’s ticket',
    () async {
      final db = LabDatabase(NativeDatabase.memory());
      addTearDown(db.close);
      final store = LabStore(db)..owner = 'a';
      await db.enqueue('a', 'p', '10', ['odd']);
      await db.enqueue('b', 'p2', '5', ['odd']);
      final id = (await db.queue('a')).single.read<String>('id');
      var offline = true;
      store.api.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            if (offline) {
              handler.reject(DioException(requestOptions: request));
              return;
            }
            if (request.method == 'POST') {
              final mutation = (request.data['mutations'] as List).single;
              expect(mutation['client_mutation_id'], id);
              handler.resolve(
                Response(
                  requestOptions: request,
                  data: {
                    'data': {
                      'results': [
                        {'client_mutation_id': id, 'status': 'accepted'},
                      ],
                    },
                  },
                ),
              );
            } else {
              handler.resolve(
                Response(
                  requestOptions: request,
                  data: {
                    'data': {'verified': true},
                  },
                ),
              );
            }
          },
        ),
      );
      await expectLater(store.sync(), throwsA(isA<DioException>()));
      expect(
        (await db.queue('a')).single.read<String>('status'),
        'pending_sync',
      );
      offline = false;
      await store.sync();
      expect(await db.queue('a'), isEmpty);
      expect(await db.queue('b'), hasLength(1));
      expect(await db.read('a'), {'verified': true});
      expect(await db.read('b'), isNull);
    },
  );
}
