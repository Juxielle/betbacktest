const markets = {
  'Résultat du match': ['1', 'X', '2'],
  'Double chance': ['1X', '12', 'X2'],
  'Les deux équipes marquent': ['BTTS', 'NO_BTTS'],
  'Total de buts': [
    'OVER_1.5',
    'UNDER_1.5',
    'OVER_2.5',
    'UNDER_2.5',
    'OVER_3.5',
    'UNDER_3.5',
  ],
};

String oddsText(Object? value) {
  final parts = value.toString().split('.');
  if (parts.length != 2) return parts.first;
  final fraction = parts.last.replaceFirst(RegExp(r'0+$'), '');
  return fraction.isEmpty ? parts.first : '${parts.first},$fraction';
}

String selectionLabel(String code, {bool standalone = false}) {
  const labels = {
    '1': '1 · Domicile',
    'X': 'X · Nul',
    '2': '2 · Extérieur',
    'BTTS': 'Oui',
    'NO_BTTS': 'Non',
  };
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
  if (other.isNotEmpty) grouped['Autres marchés'] = other;
  return grouped;
}
