const markets = {
  'Résultat du match': ['1', 'X', '2'],
  'Score exact': ['SCORE_1_1'],
  'Double chance': ['1X', '12', 'X2'],
  'Remboursé si nul': ['DNB_HOME', 'DNB_AWAY'],
  'Les deux équipes marquent': ['BTTS', 'NO_BTTS'],
};

String oddsText(Object? value) {
  final parts = value.toString().split('.');
  if (parts.length != 2) return parts.first;
  final fraction = parts.last.replaceFirst(RegExp(r'0+$'), '');
  return fraction.isEmpty ? parts.first : '${parts.first},$fraction';
}

String selectionLabel(String code, {bool standalone = false}) {
  const labels = {
    'SCORE_1_1': 'Score exact · 1–1',
    '1': '1 · Domicile',
    'X': 'X · Nul',
    '2': '2 · Extérieur',
    'BTTS': 'Oui',
    'NO_BTTS': 'Non',
  };
  if (code == 'DNB_HOME' || code == 'DNB_AWAY') {
    return "${standalone ? 'Remboursé si nul · ' : ''}${code == 'DNB_HOME' ? 'Domicile' : 'Extérieur'}";
  }
  if (code.startsWith('AH_')) {
    final line = int.parse(code.split('_').last) / 4;
    return "${standalone ? 'Handicap asiatique · ' : ''}${code.startsWith('AH_HOME') ? 'Domicile' : 'Extérieur'} ${line > 0 ? '+' : ''}${oddsText(line)}";
  }
  if (code.startsWith('OVER_') || code.startsWith('UNDER_')) {
    final direction = code.startsWith('OVER_') ? 'Plus' : 'Moins';
    return "$direction de ${oddsText(code.split('_').last)}${standalone ? ' buts' : ''}";
  }
  if (standalone && code.endsWith('BTTS')) {
    return 'Les deux équipes marquent · ${labels[code]}';
  }
  return labels[code] ?? code;
}

Map<String, List<dynamic>> groupOdds(List<dynamic> odds) {
  final grouped = <String, List<dynamic>>{};
  for (final market in markets.entries) {
    final quotes = [
      for (final code in market.value)
        ...odds.where((q) => q['selection'] == code),
    ];
    if (quotes.isNotEmpty) grouped[market.key] = quotes;
  }
  final other = odds
      .where(
        (q) => !markets.values.any((codes) => codes.contains(q['selection'])),
      )
      .toList();
  final totals = other
      .where((q) => RegExp(r'^(OVER|UNDER)_').hasMatch(q['selection']))
      .toList();
  totals.sort((a, b) {
    final x = a['selection'] as String, y = b['selection'] as String;
    final diff = double.parse(
      x.split('_').last,
    ).compareTo(double.parse(y.split('_').last));
    return diff == 0 ? x.compareTo(y) : diff;
  });
  final handicap = other
      .where((q) => q['selection'].startsWith('AH_') == true)
      .toList();
  if (totals.isNotEmpty) grouped['Total de buts'] = totals;
  if (handicap.isNotEmpty) grouped['Handicap asiatique'] = handicap;
  other.removeWhere((q) => totals.contains(q) || handicap.contains(q));
  if (other.isNotEmpty) grouped['Autres marchés'] = other;
  return grouped;
}
