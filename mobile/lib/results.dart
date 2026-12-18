import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'lab_store.dart';
import 'markets.dart';
import 'training.dart';

String money(dynamic amount) =>
    double.parse(amount.toString()).toStringAsFixed(2).replaceAll('.', ',');
String timestamp(String date) {
  if (date.length == 10) {
    return "${date.split('-').reversed.join('/')} · Heure inconnue";
  }
  final d = DateTime.parse(
    date.replaceFirst(' ', 'T') + (date.endsWith('Z') ? '' : 'Z'),
  ).toLocal().toString();
  return "${d.substring(0, 10).split('-').reversed.join('/')} · ${d.substring(11, 19)}";
}

Widget verdict(String status) {
  const names = {
    'won': 'Gagné',
    'lost': 'Perdu',
    'half_won': 'Demi-gain',
    'half_lost': 'Demi-perte',
    'void': 'Remboursé',
    'refunded': 'Remboursé',
    'cancelled': 'Annulé',
    'validated': 'En attente du résultat',
    'draft': 'Brouillon',
  };
  final positive = ['won', 'half_won'].contains(status);
  final negative = ['lost', 'half_lost'].contains(status);
  final color = positive
      ? Colors.greenAccent
      : negative
      ? Colors.redAccent.shade100
      : Colors.amberAccent;
  return Text.rich(
    TextSpan(
      children: [
        WidgetSpan(
          child: Icon(
            positive
                ? Icons.check_circle_outline
                : negative
                ? Icons.cancel_outlined
                : Icons.schedule,
            size: 15,
            color: color,
          ),
        ),
        TextSpan(text: ' ${names[status] ?? status}'),
      ],
    ),
    style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 13),
  );
}

Widget matchResult(Json leg) {
  final score = leg['actual_score'] ?? leg['simulated_score'];
  final teams = (leg['label'] as String).split(' – ');
  return Column(
    children: [
      const Divider(height: 14),
      Row(
        children: [
          Expanded(child: Text(teams.first, textAlign: TextAlign.right)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10),
            child: score == null
                ? const Text('–')
                : Column(
                    children: [
                      Text(
                        leg['actual_score'] != null
                            ? 'Score réel'
                            : 'Score fictif',
                        style: const TextStyle(fontSize: 11),
                      ),
                      Text(
                        "${score['home_score']} – ${score['away_score']}",
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
          ),
          Expanded(child: Text(teams.last)),
        ],
      ),
      Wrap(
        alignment: WrapAlignment.center,
        spacing: 10,
        children: [
          Text(
            "${selectionLabel(leg['selection'], standalone: true)} × ${oddsText(leg['locked_odds'])}",
          ),
          if (leg['verdict'] != null) verdict(leg['verdict']),
        ],
      ),
      if (leg['provider'] != null)
        Text(
          leg['provider'],
          style: const TextStyle(fontSize: 11, color: Colors.white60),
        ),
    ],
  );
}

Widget figures(Map<String, String> amounts) => Wrap(
  spacing: 14,
  runSpacing: 4,
  alignment: WrapAlignment.spaceBetween,
  children: [
    for (final e in amounts.entries)
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            e.key,
            style: const TextStyle(fontSize: 11, color: Colors.white70),
          ),
          Text(e.value, style: const TextStyle(fontWeight: FontWeight.bold)),
        ],
      ),
  ],
);

Widget ticketCard(Json t, {int? number, VoidCallback? cancel}) {
  final legs = t['total_odds'] == null
      ? <Json>[]
      : (jsonDecode(t['selections']) as List).cast<Json>();
  final currency = t['currency'] ?? '';
  final first = legs.firstOrNull;
  return Card(
    key: ValueKey(t['uuid']),
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            spacing: 6,
            children: [
              Text(
                number == null
                    ? t['portfolio_name'] ?? 'Ticket'
                    : 'Ticket $number',
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
              verdict(t['status']),
            ],
          ),
          Text(
            "${legs.length > 1 ? 'Combiné' : 'Simple'} · N° ${t['uuid'].toString().split('-').first}",
            style: const TextStyle(fontSize: 12),
          ),
          if (number != null)
            ...legs.map(matchResult)
          else if (legs.isNotEmpty)
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              dense: true,
              title: Text("${legs.length} match${legs.length == 1 ? '' : 's'}"),
              children: legs.map(matchResult).toList(),
            ),
          const Divider(height: 12),
          figures({
            'Mise': "${money(t['stake'])} $currency",
            'Cote totale': oddsText(t['total_odds'] ?? '—'),
            'Retour': t['payout'] == null
                ? '—'
                : "${money(t['payout'])} $currency",
          }),
          const SizedBox(height: 6),
          Text(
            "${first?['training'] == true
                ? 'Entraînement'
                : first?['simulated_score'] != null
                ? 'Simulation fictive'
                : 'Matchs à venir'} · ${timestamp(t['created_at'])}",
            style: const TextStyle(fontSize: 11, color: Colors.white60),
          ),
          if (cancel != null && t['status'] == 'validated')
            TextButton(
              onPressed: cancel,
              child: const Text('Annuler ce ticket'),
            ),
        ],
      ),
    ),
  );
}

Widget ticketGrid(List<Widget> children) => LayoutBuilder(
  builder: (context, box) {
    final width = box.maxWidth >= 620 ? box.maxWidth / 2 : box.maxWidth;
    return Wrap(
      children: [
        for (final card in children) SizedBox(width: width, child: card),
      ],
    );
  },
);

Widget simulationResults(List<Json> results, VoidCallback restart) {
  final settled = [
    for (final r in results)
      if (r['ticket']?['payout'] != null) r['ticket'],
  ];
  int total(String key) => settled.fold(
    0,
    (sum, t) => sum + (double.parse(t[key].toString()) * 100).round(),
  );
  final stake = total('stake'), paid = total('payout');
  final currency = settled.firstOrNull?['currency'] ?? '';
  return Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const Text(
        'Résultats de la simulation',
        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 19),
      ),
      if (settled.isNotEmpty) ...[
        Text(
          "${settled.where((t) => t['status'] == 'won').length} gagnés · ${settled.where((t) => t['status'] == 'lost').length} perdus",
        ),
        figures({
          'Mises': money(stake / 100),
          'Retour': money(paid / 100),
          'Bilan net': '${money((paid - stake) / 100)} $currency',
        }),
      ],
      FilledButton(
        onPressed: restart,
        child: Text(
          results.any((r) => r['ticket'] == null)
              ? 'Corriger les tickets refusés'
              : 'Nouvelle simulation',
        ),
      ),
      ticketGrid([
        for (final (i, r) in results.indexed)
          if (r['ticket'] != null)
            ticketCard(r['ticket'], number: i + 1)
          else
            Card(
              child: ListTile(
                title: Text('Ticket ${i + 1} refusé'),
                subtitle: Text(r['message'] ?? 'Vérifiez vos sélections.'),
              ),
            ),
      ]),
    ],
  );
}

const periods = [
  'Aujourd’hui',
  'Hier',
  '7 derniers jours',
  '1 mois',
  '3 mois',
  'Tout',
];
Map<String, String> range(String period) {
  if (period == 'Tout') return {};
  final n = DateTime.now();
  final today = DateTime(n.year, n.month, n.day);
  var from = today;
  if (period == 'Hier' || period == '7 derniers jours') {
    from = DateTime(n.year, n.month, n.day - (period == 'Hier' ? 1 : 6));
  }
  if (period.endsWith('mois')) {
    final month = n.month - int.parse(period[0]);
    from = DateTime(
      n.year,
      month,
      n.day.clamp(1, DateTime(n.year, month + 1, 0).day),
    );
  }
  final end = period == 'Hier' ? today : DateTime(n.year, n.month, n.day + 1);
  return {
    'from': from.toUtc().toString().substring(0, 19),
    'until': end.toUtc().toString().substring(0, 19),
  };
}

class History extends StatefulWidget {
  const History({super.key, required this.api});
  final Dio api;
  @override
  State<History> createState() => _HistoryState();
}

class _HistoryState extends State<History> {
  String period = periods.first, simulation = '';
  int page = 1;
  bool cancelling = false;
  Future<Json>? response;
  void load() {
    setState(() => response = null);
  }

  Future<void> cancel(String id) async {
    if (cancelling) return;
    setState(() => cancelling = true);
    try {
      await widget.api.post('/tickets/$id/cancel');
      if (mounted) load();
    } on DioException {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Annulation impossible.')));
      }
    } finally {
      if (mounted) setState(() => cancelling = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Historique')),
    body: ListView(
      padding: const EdgeInsets.all(12),
      children: [
        field('Période', period, {for (final p in periods) p: p}, (p) {
          period = p;
          simulation = '';
          page = 1;
          load();
        }),
        FutureBuilder<Json>(
          future: response ??= widget.api
              .get(
                '/tickets',
                queryParameters: {
                  ...range(period),
                  'page': page,
                  if (simulation != '') 'simulation_id': simulation,
                },
              )
              .then((r) => r.data['data'] as Json),
          builder: (context, s) {
            if (s.hasError) {
              return TextButton(
                onPressed: load,
                child: const Text('Historique indisponible · Réessayer'),
              );
            }
            if (s.connectionState != ConnectionState.done) {
              return const LinearProgressIndicator();
            }
            final data = s.requireData;
            final options = <String, String>{
              '': 'Toutes les simulations',
              for (final b in data['simulations'])
                b['simulation_id'] ?? 'unassigned':
                    "${b['simulation_id'] == null ? 'Sans simulation' : '${timestamp(b['started_at'])} · N° ${b['simulation_id'].substring(0, 6)}'} · ${b['ticket_count']} ticket(s)",
            };
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                field(
                  'Simulation',
                  options.containsKey(simulation) ? simulation : '',
                  options,
                  (id) {
                    simulation = id;
                    page = 1;
                    load();
                  },
                ),
                if (cancelling) const LinearProgressIndicator(),
                Text(
                  data['total'] == 0
                      ? 'Aucun ticket sur cette période.'
                      : "${data['total']} ticket(s)",
                ),
                ticketGrid([
                  for (final t in data['data'])
                    ticketCard(t, cancel: () => cancel(t['uuid'])),
                ]),
                if (data['last_page'] > 1)
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      IconButton(
                        tooltip: 'Précédent',
                        onPressed: page == 1
                            ? null
                            : () {
                                page--;
                                load();
                              },
                        icon: const Icon(Icons.chevron_left),
                      ),
                      Text("$page / ${data['last_page']}"),
                      IconButton(
                        tooltip: 'Suivant',
                        onPressed: page >= data['last_page']
                            ? null
                            : () {
                                page++;
                                load();
                              },
                        icon: const Icon(Icons.chevron_right),
                      ),
                    ],
                  ),
              ],
            );
          },
        ),
      ],
    ),
  );
}
