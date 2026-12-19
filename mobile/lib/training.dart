import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'lab_store.dart';

class ArchiveFilter {
  String? competition, season, source;
  int day = 1;
  int limit = 20;
  Future<List<Json>>? catalog;
  Future<Json>? page;
  void select({String? league, String? year, int round = 1}) {
    competition = league ?? competition;
    season = year;
    day = round;
    source = null;
    limit = 20;
    page = null;
  }
}

const preferred = [
  'Bet365 · ouverture',
  'Beat The Bookie · moyenne · clôture',
  'TipsterArea · affichée',
];
const resultCodes = ['1', 'X', '2'];

List<Json> prices(
  Json m,
  String provider,
  bool cup, {
  List<String> priority = preferred,
}) {
  final quotes = (m['odds'] as List).cast<Json>();
  final selected = <String, Json>{};
  final sources = quotes.map((q) => q['provider'] as String).toSet();
  if (cup) {
    final fallback = [...priority, ...sources]
        .where(
          (name) => resultCodes.every(
            (code) => quotes.any(
              (q) => q['provider'] == name && q['selection'] == code,
            ),
          ),
        )
        .firstOrNull;
    for (final q in quotes) {
      if (resultCodes.contains(q['selection']) &&
          (q['provider'] == fallback ||
              !selected.containsKey(q['selection']))) {
        selected[q['selection']] = q;
      }
    }
    for (final q in quotes) {
      if (q['provider'] == (sources.contains(provider) ? provider : fallback)) {
        selected[q['selection']] = q;
      }
    }
  } else {
    if (m['playoff'] == true) {
      for (final q in quotes) {
        selected.putIfAbsent(q['selection'], () => q);
      }
    }
    for (final name in [
      'Estimation BETLAB',
      ...sources.where((s) => s.endsWith(' · moyenne')),
      provider,
    ]) {
      for (final q in quotes) {
        if (q['provider'] == name) selected[q['selection']] = q;
      }
    }
    if (selected.isEmpty) {
      for (final q in quotes) {
        if (q['provider'].endsWith(' · moyenne · clôture')) {
          selected[q['selection']] = q;
        }
      }
    }
  }
  return selected.values.toList();
}

Widget field<T>(
  String label,
  T value,
  Map<T, String> choices,
  ValueChanged<T>? change,
) {
  return InputDecorator(
    decoration: InputDecoration(labelText: label, isDense: true),
    child: DropdownButtonHideUnderline(
      child: DropdownButton<T>(
        isExpanded: true,
        isDense: true,
        value: value,
        items: [
          for (final e in choices.entries)
            DropdownMenuItem(
              value: e.key,
              child: Text(e.value, overflow: TextOverflow.ellipsis),
            ),
        ],
        onChanged: change == null
            ? null
            : (v) {
                if (v != null) change(v);
              },
      ),
    ),
  );
}

class TrainingMatches extends StatefulWidget {
  const TrainingMatches({
    super.key,
    required this.api,
    required this.filter,
    required this.render,
  });
  final Dio api;
  final ArchiveFilter filter;
  final Widget Function(Json) render;
  @override
  State<TrainingMatches> createState() => _TrainingMatchesState();
}

class _TrainingMatchesState extends State<TrainingMatches> {
  ArchiveFilter get f => widget.filter;
  Widget retry() => TextButton.icon(
    onPressed: () => setState(() {
      f.catalog = null;
      f.page = null;
    }),
    icon: const Icon(Icons.refresh),
    label: const Text('Archive indisponible · Réessayer'),
  );
  @override
  Widget build(BuildContext context) => FutureBuilder<List<Json>>(
    future: f.catalog ??= widget.api
        .get('/training/competitions')
        .then((r) => (r.data['data'] as List).cast<Json>()),
    builder: (context, snap) {
      if (snap.hasError) return retry();
      if (!snap.hasData) return const LinearProgressIndicator();
      final catalog = snap.requireData;
      if (catalog.isEmpty) return const Text('Aucune compétition disponible.');
      final league =
          catalog.where((c) => c['id'] == f.competition).firstOrNull ??
          catalog.first;
      final seasons = (league['seasons'] as List).cast<String>();
      final year = seasons.contains(f.season) ? f.season : seasons.lastOrNull;
      final international = ['CAN', 'World_Cup', 'Euro'].contains(league['id']);
      final cup =
          international ||
          ['Europa_League', 'Champions_League'].contains(league['id']);
      final priority = international
          ? ['bwin', 'unibet', 'bet-at-home', ...preferred]
          : preferred;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          field<String>('Compétition', league['id'], {
            for (final c in catalog) c['id']: c['name'],
          }, (id) => setState(() => f.select(league: id))),
          if (year == null)
            const Text('Aucun calendrier importé pour cette compétition.')
          else ...[
            field('Saison', year, {
              for (final s in seasons) s: s,
            }, (s) => setState(() => f.select(year: s))),
            FutureBuilder<Json>(
              future: f.page ??= widget.api
                  .get(
                    '/training',
                    queryParameters: {
                      'competition': league['id'],
                      'season': year,
                      'day': f.day,
                    },
                  )
                  .then((r) => r.data['data'] as Json),
              builder: (context, s) {
                if (s.hasError) return retry();
                if (s.connectionState != ConnectionState.done) {
                  return const LinearProgressIndicator();
                }
                final page = s.requireData;
                final matches = (page['matches'] as List).cast<Json>();
                final sources =
                    matches
                        .expand(
                          (m) => (m['odds'] as List).map(
                            (q) => q['provider'] as String,
                          ),
                        )
                        .where((v) => v != 'Estimation BETLAB')
                        .toSet()
                        .toList()
                      ..sort();
                final provider = sources.contains(f.source)
                    ? f.source
                    : (cup
                              ? priority.where(sources.contains).firstOrNull
                              : sources
                                    .where((v) => v.endsWith(' · moyenne'))
                                    .firstOrNull) ??
                          sources.firstOrNull;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    field<int>(
                      cup ? 'Tour' : 'Journée',
                      f.day,
                      {for (final d in page['days']) d['day']: d['label']},
                      (day) => setState(() => f.select(year: year, round: day)),
                    ),
                    if (provider != null)
                      field(
                        'Source des cotes',
                        provider,
                        {for (final name in sources) name: name},
                        (name) => setState(() => f.source = name),
                      ),
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      child: Text(
                        "${matches.length} sur ${page['total']} matchs · ${cup ? 'Score à 90 minutes' : 'Cotes historiques'}",
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                    for (final m in matches.take(f.limit))
                      widget.render({
                        ...m,
                        if (provider != null)
                          'odds': prices(m, provider, cup, priority: priority),
                      }),
                    if (matches.length > f.limit)
                      OutlinedButton(
                        onPressed: () => setState(() => f.limit += 20),
                        child: const Text('Voir plus de matchs'),
                      ),
                  ],
                );
              },
            ),
          ],
        ],
      );
    },
  );
}
