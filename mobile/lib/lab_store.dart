import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';
import 'package:workmanager/workmanager.dart';
import 'core/config/app_config.dart';

typedef Json = Map<String, dynamic>;

class LabDatabase extends GeneratedDatabase {
  LabDatabase(super.executor);
  @override
  int get schemaVersion => 1;
  @override
  Iterable<TableInfo<Table, Object?>> get allTables => const [];
  @override
  MigrationStrategy get migration => MigrationStrategy(
    onCreate: (m) async {
      await customStatement(
        'CREATE TABLE cache (owner TEXT PRIMARY KEY, payload TEXT NOT NULL)',
      );
      await customStatement(
        'CREATE TABLE outbox (id TEXT PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL)',
      );
    },
  );
  Future<List<QueryRow>> queue(String owner) => customSelect(
    'SELECT * FROM outbox WHERE owner=? ORDER BY rowid',
    variables: [Variable(owner)],
  ).get();
  Future<Json?> read(String owner) async {
    final row = await customSelect(
      'SELECT payload FROM cache WHERE owner=?',
      variables: [Variable(owner)],
    ).getSingleOrNull();
    return row == null ? null : jsonDecode(row.read<String>('payload')) as Json;
  }

  Future<void> enqueue(
    String owner,
    String portfolio,
    String stake,
    List<String> selections, {
    String? batch,
    bool instant = false,
  }) async {
    final id = const Uuid().v4();
    await customStatement('INSERT INTO outbox VALUES (?,?,?,?)', [
      id,
      owner,
      jsonEncode({
        'client_mutation_id': id,
        'portfolio_id': portfolio,
        'stake': stake,
        'selections': selections,
        'instant': instant,
        'batch': batch,
      }),
      'pending_sync',
    ]);
  }
}

class LabStore {
  LabStore(this.db);
  final LabDatabase db;
  static const storage = FlutterSecureStorage();
  final api = Dio(
    BaseOptions(
      baseUrl: AppConfig.apiBaseUrl,
      headers: {'Accept': 'application/json'},
      connectTimeout: const Duration(seconds: 6),
      receiveTimeout: const Duration(seconds: 12),
    ),
  );
  String? owner;
  static Future<LabStore> open() async {
    final dir = await getApplicationSupportDirectory();
    final store = LabStore(
      LabDatabase(NativeDatabase(File('${dir.path}/lab.sqlite'))),
    );
    final saved = await storage.read(key: 'lab-session');
    if (saved != null) {
      store.attach(jsonDecode(saved) as Json);
    }
    return store;
  }

  void attach(Json data) {
    owner = data['owner'];
    api.options.headers['Authorization'] = 'Bearer ${data['token']}';
  }

  Future<void> login(String email, String password) async {
    final device = await storage.read(key: 'device') ?? const Uuid().v4();
    await storage.write(key: 'device', value: device);
    final response = await api.post(
      '/auth/login',
      data: {
        'email': email,
        'password': password,
        'device_uuid': device,
        'platform': Platform.isAndroid
            ? 'android'
            : Platform.isIOS
            ? 'ios'
            : 'desktop',
      },
    );
    final data = response.data['data'];
    final session = {'owner': data['user']['uuid'], 'token': data['token']};
    await storage.write(key: 'lab-session', value: jsonEncode(session));
    attach(session);
  }

  Future<void> logout() async {
    try {
      await api.post('/auth/logout');
    } on DioException catch (e) {
      if (e.response?.statusCode != 401) {
        rethrow;
      }
    }
    await storage.delete(key: 'lab-session');
    api.options.headers.remove('Authorization');
    owner = null;
  }

  Future<void> sync() async {
    final user = owner;
    if (user == null) {
      return;
    }
    final queued = (await db.queue(user))
        .where((r) => r.read<String>('status') == 'pending_sync')
        .map((r) => jsonDecode(r.read<String>('payload')) as Json);
    final batches = <String, List<Json>>{};
    for (final item in queued) {
      final key = item['batch'] ?? item['client_mutation_id'];
      (batches[key] ??= []).add(item);
    }
    for (final batch in batches.entries) {
      final response = await api.post(
        '/sync',
        options: Options(headers: {'Idempotency-Key': batch.key}),
        data: {'mutations': batch.value},
      );
      await db.transaction(() async {
        for (final item in response.data['data']['results']) {
          final id = item['client_mutation_id'];
          if (item['status'] == 'accepted') {
            await db.customStatement(
              'DELETE FROM outbox WHERE id=? AND owner=?',
              [id, user],
            );
          } else {
            await db.customStatement(
              'UPDATE outbox SET status=? WHERE id=? AND owner=?',
              ['${item['status']} · ${item['message']}', id, user],
            );
          }
        }
      });
    }
    final response = await api.get('/sync/pull');
    await db.customStatement('INSERT OR REPLACE INTO cache VALUES (?,?)', [
      user,
      jsonEncode(response.data['data']),
    ]);
  }
}

@pragma('vm:entry-point')
void syncWorker() {
  Workmanager().executeTask((task, input) async {
    final store = await LabStore.open();
    try {
      await store.sync();
      return true;
    } on DioException {
      return false;
    } finally {
      await store.db.close();
    }
  });
}
