import 'dart:io';
import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path_provider/path_provider.dart';

String get devicePlatform => Platform.isAndroid
    ? 'android'
    : Platform.isIOS
    ? 'ios'
    : 'desktop';

Future<QueryExecutor> openDatabase() async {
  final dir = await getApplicationSupportDirectory();
  return NativeDatabase(File('${dir.path}/lab.sqlite'));
}
