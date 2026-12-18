import 'package:betlab_mobile/markets.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Remboursé si nul reste distinct du handicap et du 1N2', () {
    final grouped = groupOdds([
      for (final code in ['1', 'DNB_HOME', 'DNB_AWAY', 'AH_HOME_0'])
        {'selection': code},
    ]);
    expect(grouped['Remboursé si nul'], hasLength(2));
    expect(selectionLabel('DNB_AWAY', standalone: true),
        'Remboursé si nul · Extérieur');
  });
  test('Decimal odds preserve significant digits', () {
    expect(oddsText('10.0000'), '10');
    expect(oddsText('1.8500'), '1,85');
    expect(oddsText('2.0105'), '2,0105');
    expect(oddsText(10), '10');
  });
  test('Markets are ordered and keep unfamiliar selections', () {
    final grouped = groupOdds([
      for (final code in ['2', 'OVER_2.5', '1', 'NEXT']) {'selection': code},
    ]);
    expect(grouped.keys, [
      'Résultat du match',
      'Total de buts',
      'Autres marchés',
    ]);
    expect(grouped.values.first.first['selection'], '1');
    expect(selectionLabel('OVER_2.5'), 'Plus de 2,5');
  });
}
