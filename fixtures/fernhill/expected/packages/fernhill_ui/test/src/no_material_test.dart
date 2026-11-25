import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// D02: the package builds on the widgets layer only.
void main() {
  test('lib/ imports neither Material nor Cupertino', () {
    final banned = RegExp(
      r'''^\s*(import|export)\s+['"]package:(flutter/(material|cupertino)\.dart|material_ui/|cupertino_ui/)''',
      multiLine: true,
    );
    final offenders = Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where((f) => f.path.endsWith('.dart'))
        .where((f) => banned.hasMatch(f.readAsStringSync()))
        .map((f) => f.path)
        .toList();
    expect(offenders, isEmpty);
  });

  test('pubspec depends on neither material_ui nor cupertino_ui', () {
    final pubspec = File('pubspec.yaml').readAsStringSync();
    final deps = pubspec.split(RegExp('^dev_dependencies:', multiLine: true));
    expect(deps.first, isNot(matches(RegExp('(material_ui|cupertino_ui):'))));
  });
}
