import 'package:drift/drift.dart';
import 'package:drift/wasm.dart';

const devicePlatform = 'web';

Future<QueryExecutor> openDatabase() async {
  final database = await WasmDatabase.open(
    databaseName: 'betlab',
    sqlite3Uri: Uri.base.resolve('sqlite3.wasm'),
    driftWorkerUri: Uri.base.resolve('drift_worker.js'),
  );
  return database.resolvedExecutor;
}
