import 'dart:io';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:uuid/uuid.dart';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:dio/dio.dart';
import 'package:workmanager/workmanager.dart';
import 'core/config/app_config.dart';
import 'core/theme/betlab_theme.dart';
import 'lab_store.dart';
import 'markets.dart';
import 'training.dart';
import 'results.dart';
import 'l10n/app_localizations.dart';
import 'features/profile/presentation/secondary_hub_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final store = await LabStore.open();
  runApp(ProviderScope(child: BetlabMobileApp(store: store)));
  if (!kIsWeb && Platform.isAndroid) {
    await Workmanager().initialize(syncWorker);
    await Workmanager().registerPeriodicTask(
      'betlab-sync',
      'sync',
      frequency: const Duration(minutes: 15),
      constraints: Constraints(networkType: NetworkType.connected),
    );
  }
}

class BetlabMobileApp extends StatelessWidget {
  const BetlabMobileApp({super.key, this.store});
  final LabStore? store;
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: AppConfig.appName,
    locale: const Locale(
      String.fromEnvironment('BETLAB_LOCALE', defaultValue: 'fr'),
    ),
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    debugShowCheckedModeBanner: false,
    theme: BetlabTheme.darkTheme(),
    home: LabHome(store: store),
  );
}

class Draft {
  Draft(this.picks, this.stake);
  final Map<String, Json> picks;
  String stake;
  double get odds => picks.values.fold<double>(
    1,
    (product, q) => product * double.parse(q['odds'].toString()),
  );
  bool get valid =>
      picks.isNotEmpty &&
      RegExp(r'^\d{1,9}(\.\d{1,2})?$').hasMatch(stake) &&
      double.parse(stake) > 0;
}

class LabHome extends StatefulWidget {
  const LabHome({super.key, this.store});
  final LabStore? store;
  @override
  State<LabHome> createState() => _LabHomeState();
}

class _LabHomeState extends State<LabHome> with WidgetsBindingObserver {
  static const icons = [
    Icons.dashboard_outlined,
    Icons.sports_soccer_outlined,
    Icons.receipt_long_outlined,
    Icons.analytics_outlined,
    Icons.person_outline,
  ];
  final email = TextEditingController(), password = TextEditingController();
  final drafts = <Draft>[];
  final picks = <String, Json>{};
  final selectedMarkets = <String, String>{};
  var archive = ArchiveFilter();
  bool training = true, instant = true;
  String nextStake = '10';
  List<Json> results = [];
  String? currentBatch;
  List<Draft> submitted = [];

  void resetTickets() {
    picks.clear();
    drafts.clear();
    selectedMarkets.clear();
    nextStake = '10';
  }

  void create() {
    if (picks.isEmpty || drafts.length >= 50 || busy) return;
    setState(() {
      drafts.add(Draft(Map.of(picks), nextStake));
      picks.clear();
      nextStake = '10';
      index = 2;
    });
  }

  void toggle(Json m, Json q, bool on) {
    final id = m['uuid'] as String;
    if (on) {
      picks[id] = {...q, 'label': "${m['home']} – ${m['away']}"};
    } else {
      picks.remove(id);
      if (picks.isEmpty) nextStake = '10';
    }
  }

  Future<void> simulate() async {
    if (busy || wallet == null || drafts.isEmpty || picks.isNotEmpty) return;
    final batch = const Uuid().v4();
    await refresh(() async {
      await store.db.transaction(() async {
        for (final d in drafts) {
          await store.db.enqueue(
            store.owner!,
            wallet!,
            d.stake,
            [for (final q in d.picks.values) q['uuid']],
            instant: instant,
            training: training,
            batch: batch,
          );
        }
      });
      currentBatch = batch;
      submitted = List.of(drafts);
      resetTickets();
    });
    // Après une mise en attente hors ligne, le résultat sera dans l’historique.
    // Une synchronisation ultérieure ne doit pas remplacer la composition en cours.
    if (currentBatch == batch) {
      currentBatch = null;
      submitted = [];
    }
  }

  void receive(String batch, List<Json> entries) {
    if (currentBatch != batch) return;
    currentBatch = null;
    results = entries;
    for (final (i, r) in entries.indexed) {
      if (r['ticket'] == null && i < submitted.length) drafts.add(submitted[i]);
    }
    submitted = [];
    index = 2;
  }

  Future<void> history() async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => History(api: store.api)),
    );
    if (mounted && connected) await refresh();
  }

  Widget pickRow(MapEntry<String, Json> entry, VoidCallback remove) {
    final q = entry.value;
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(q['label']),
              Text(
                "${selectionLabel(q['selection'], standalone: true)} × ${oddsText(q['odds'])}",
                style: const TextStyle(color: Colors.greenAccent),
              ),
              if (q['provider'] != null)
                Text(q['provider'], style: const TextStyle(fontSize: 11)),
            ],
          ),
        ),
        IconButton(
          tooltip: 'Retirer la sélection',
          onPressed: busy ? null : () => setState(remove),
          icon: const Icon(Icons.close),
        ),
      ],
    );
  }

  Widget draftCard(Draft d, int n) {
    return Card(
      key: ObjectKey(d),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    "Ticket $n · ${d.picks.length == 1 ? 'Simple' : 'Combiné'}",
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
                IconButton(
                  tooltip: 'Dupliquer le ticket $n',
                  onPressed: busy || picks.isNotEmpty || drafts.length >= 50
                      ? null
                      : () => setState(() {
                          picks.addAll(d.picks);
                          nextStake = d.stake;
                          index = 1;
                        }),
                  icon: const Icon(Icons.copy_outlined),
                ),
                IconButton(
                  tooltip: 'Supprimer le ticket $n',
                  onPressed: busy
                      ? null
                      : () => setState(() => drafts.remove(d)),
                  icon: const Icon(Icons.delete_outline),
                ),
              ],
            ),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              dense: true,
              title: Text(
                "${d.picks.length} match${d.picks.length > 1 ? 's' : ''}",
              ),
              children: [
                for (final e in d.picks.entries)
                  pickRow(e, () {
                    d.picks.remove(e.key);
                    if (d.picks.isEmpty) drafts.remove(d);
                  }),
              ],
            ),
            TextFormField(
              initialValue: d.stake,
              enabled: !busy,
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              decoration: const InputDecoration(
                labelText: 'Mise virtuelle',
                isDense: true,
              ),
              onChanged: (s) =>
                  setState(() => d.stake = s.replaceAll(',', '.')),
            ),
            const SizedBox(height: 6),
            figures({
              'Cote totale': oddsText(d.odds.toStringAsFixed(4)),
              'Retour potentiel': d.valid
                  ? money(d.odds * double.parse(d.stake))
                  : '—',
            }),
          ],
        ),
      ),
    );
  }

  Widget workspace(List portfolios) {
    final account = portfolios.where((p) => p['uuid'] == wallet).firstOrNull;
    final invalid = drafts.indexWhere((d) => !d.valid);
    final total = drafts.fold<int>(
      0,
      (sum, d) => sum + (d.valid ? (double.parse(d.stake) * 100).round() : 0),
    );
    final balance =
        (double.parse((account?['available_balance'] ?? 0).toString()) * 100)
            .round();
    final warning = account == null
        ? 'Créez un portefeuille dans Accueil.'
        : invalid >= 0
        ? 'Vérifiez la mise du ticket ${invalid + 1}.'
        : total > balance
        ? 'Solde virtuel insuffisant.'
        : !training &&
              !instant &&
              data['features']?['combined_tickets_enabled'] != true &&
              drafts.any((d) => d.picks.length > 1)
        ? 'Choisissez la simulation instantanée pour les combinés.'
        : picks.isNotEmpty
        ? 'Créez un ticket avec la sélection en cours avant de simuler.'
        : '';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (portfolios.isNotEmpty)
          field<String>('Portefeuille', wallet!, {
            for (final p in portfolios)
              p['uuid']:
                  "${p['name']} · ${p['available_balance']} ${p['currency']}",
          }, busy ? null : (v) => setState(() => wallet = v)),
        if (picks.isNotEmpty)
          for (final e in picks.entries)
            pickRow(e, () {
              picks.remove(e.key);
              if (picks.isEmpty) nextStake = '10';
            }),
        OutlinedButton.icon(
          onPressed: busy ? null : () => setState(() => index = 1),
          icon: const Icon(Icons.sports_soccer),
          label: const Text('Sélectionner des matchs'),
        ),
        if (drafts.isEmpty && picks.isEmpty)
          const Text(
            'Sélectionnez vos cotes, puis cliquez sur « Nouveau ticket ».',
          ),
        Text('Mes tickets · ${drafts.length}/50'),
        for (final (i, d) in drafts.indexed) draftCard(d, i + 1),
        if (training)
          const Text(
            'Entraînement · scores réels à 90 minutes après validation.',
          )
        else
          SwitchListTile(
            value: instant,
            onChanged: busy ? null : (v) => setState(() => instant = v),
            title: Text(
              instant
                  ? 'Simulation instantanée · scores fictifs'
                  : 'Attendre les résultats officiels',
            ),
          ),
        if (warning.isNotEmpty)
          Text(warning, style: const TextStyle(color: Colors.amberAccent)),
        if (drafts.isNotEmpty)
          Text(
            "Mise totale · ${money(total / 100)} ${account?['currency'] ?? ''}",
          ),
        FilledButton(
          onPressed: busy || drafts.isEmpty || warning.isNotEmpty
              ? null
              : simulate,
          child: const Text('Simuler'),
        ),
      ],
    );
  }

  Widget matchCard(Json m) {
    const shortTitles = {
      'Résultat du match': '1X2',
      'Les deux équipes marquent': 'Les deux marquent',
      'Total de buts': 'Over / Under',
      'Autres marchés': 'Autres',
    };
    final grouped = groupOdds(m['odds']);
    final titles = grouped.keys.toList();
    final selected = selectedMarkets[m['uuid']];
    final market = titles.contains(selected) ? selected : titles.firstOrNull;
    return Card(
      key: ValueKey(m['uuid']),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              spacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  '${m['home']} – ${m['away']}',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                Text(
                  "${timestamp(m['kickoff_at'])} · ${m['round_label'] ?? (m['playoff'] == true
                          ? 'Barrage de maintien'
                          : m['day'] != null
                          ? 'J${m['day']}'
                          : m['data_origin'] == 'synthetic_dev'
                          ? 'Démo'
                          : 'À venir')}",
                  style: Theme.of(context).textTheme.labelSmall,
                ),
              ],
            ),
            if (market != null)
              DefaultTabController(
                key: ValueKey(titles.join('|')),
                length: titles.length,
                initialIndex: titles.indexOf(market),
                child: TabBar(
                  isScrollable: true,
                  tabAlignment: TabAlignment.start,
                  labelPadding: const EdgeInsets.symmetric(horizontal: 7),
                  labelStyle: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                  onTap: (i) =>
                      setState(() => selectedMarkets[m['uuid']] = titles[i]),
                  tabs: [
                    for (final title in titles)
                      Tab(
                        height: 34,
                        child: Semantics(
                          label: title,
                          excludeSemantics: true,
                          child: Text(shortTitles[title] ?? title),
                        ),
                      ),
                  ],
                ),
              ),
            if (picks[m['uuid']] case final Json chosen)
              if (!(grouped[market]?.any((q) => q['uuid'] == chosen['uuid']) ??
                  false))
                Text(
                  "Choix actuel · ${selectionLabel(chosen['selection'], standalone: true)} × ${oddsText(chosen['odds'])}",
                ),
            if (training && grouped[market] != null)
              Text(
                grouped[market]!.map((q) => q['provider']).toSet().join(' / '),
                style: const TextStyle(fontSize: 11, color: Colors.white70),
              ),
            if (grouped[market] == null)
              const Text('Cotes indisponibles pour ce marché'),
            Wrap(
              spacing: 4,
              runSpacing: 4,
              children: [
                for (final q in grouped[market] ?? [])
                  ChoiceChip(
                    label: Text(
                      '${selectionLabel(q['selection'])} · ${q['provider'] == 'Estimation BETLAB' ? '≈' : ''}${oddsText(q['odds'])}',
                    ),
                    showCheckmark: false,
                    visualDensity: VisualDensity.compact,
                    materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    selected: picks[m['uuid']]?['uuid'] == q['uuid'],
                    onSelected:
                        busy ||
                            drafts.length >= 50 ||
                            (picks.length >= 20 &&
                                !picks.containsKey(m['uuid']))
                        ? null
                        : (on) => setState(() => toggle(m, q, on)),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  int index = 0;
  bool busy = false;
  String info = '';
  Json data = {};
  List<String> queue = [];
  String? wallet;
  LabStore get store => widget.store!;
  bool get connected => widget.store?.owner != null;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    if (connected) {
      refresh();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && connected && !busy) {
      refresh();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    email.dispose();
    password.dispose();

    super.dispose();
  }

  Future<void> read() async {
    final owner = store.owner;
    if (owner == null) {
      data = {};
      queue = [];
      resetTickets();
      wallet = null;
      results = [];
      submitted = [];
      currentBatch = null;
      archive = ArchiveFilter();
      index = 0;
      training = true;
      instant = true;
      return;
    }
    data = await store.db.read(owner) ?? {};
    if (!training) {
      final visible = {
        for (final m in data['matches'] ?? [])
          for (final q in m['odds']) q['uuid'],
      };
      bool stale(Map<String, Json> d) =>
          d.values.any((q) => !visible.contains(q['uuid']));
      if (stale(picks) || drafts.any((d) => stale(d.picks))) {
        picks.removeWhere((_, q) => !visible.contains(q['uuid']));
        drafts.removeWhere((d) => stale(d.picks));
        info = 'Cote expirée. Les tickets concernés ont été retirés.';
      }
    }
    queue = (await store.db.queue(owner))
        .map(
          (r) =>
              '${r.read<String>('status')} · ${jsonDecode(r.read<String>('payload'))['stake']}',
        )
        .toList();
    final portfolios = data['portfolios'] as List? ?? [];
    if (!portfolios.any((p) => p['uuid'] == wallet)) {
      wallet = portfolios.isEmpty ? null : portfolios.first['uuid'];
    }
  }

  Future<void> refresh([Future<void> Function()? task]) async {
    if (busy) {
      return;
    }
    setState(() {
      busy = true;
      info = '';
    });
    try {
      if (task != null) {
        await task();
      }
      await read();
      if (mounted) {
        setState(() {});
      }
      await store.sync(onBatch: receive);
      await read();
    } on DioException catch (e) {
      info = e.response == null
          ? 'Hors ligne · données locales. Les tickets en attente seront renvoyés.'
          : 'Échec de la requête (${e.response?.statusCode}). Vérifiez votre compte.';
    } catch (e) {
      info = 'Synchronisation impossible. Réessayez.';
    } finally {
      if (mounted) {
        setState(() {
          busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final labels = AppLocalizations.of(context)!;
    final sections = [
      labels.navHome,
      labels.navMatches,
      labels.navSimulate,
      labels.navStrategies,
      labels.navProfile,
    ];
    final portfolios = data['portfolios'] as List? ?? [];
    final matches = data['matches'] as List? ?? [];
    return Scaffold(
      appBar: AppBar(
        title: const Text(AppConfig.appName),
        actions: [
          if (connected)
            IconButton(
              tooltip: 'Historique',
              onPressed: busy ? null : history,
              icon: const Icon(Icons.history),
            ),
          Chip(
            label: Text(
              connected && MediaQuery.sizeOf(context).width < 370
                  ? 'VIRTUEL'
                  : 'SIMULATION VIRTUELLE',
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
            ),
          ),
          if (connected)
            IconButton(
              onPressed: busy ? null : () => refresh(),
              icon: const Icon(Icons.sync),
            ),
        ],
      ),
      bottomSheet: connected && (index == 1 || index == 2) && results.isEmpty
          ? SafeArea(
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 4,
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: FilledButton(
                        onPressed: busy || picks.isEmpty || drafts.length >= 50
                            ? null
                            : create,
                        child: Text(
                          picks.isEmpty
                              ? 'Nouveau ticket'
                              : 'Nouveau ticket · ${picks.length}',
                        ),
                      ),
                    ),
                    if (index == 1)
                      TextButton(
                        onPressed: () => setState(() => index = 2),
                        child: Text('Tickets (${drafts.length})'),
                      ),
                  ],
                ),
              ),
            )
          : null,
      body: ListView(
        key: ValueKey((index, results.isNotEmpty)),
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 90),
        children: [
          Text(
            sections[index],
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const SizedBox(height: 16),
          if (busy) const LinearProgressIndicator(),
          if (info.isNotEmpty) Text(info),
          if (!connected) ...[
            const Text(
              'Capital fictif sans valeur monétaire. Connectez-vous avec votre compte BETLAB.',
            ),
            TextField(
              controller: email,
              decoration: const InputDecoration(labelText: 'Adresse e-mail'),
            ),
            TextField(
              controller: password,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mot de passe'),
            ),
            FilledButton(
              onPressed: busy || widget.store == null
                  ? null
                  : () => refresh(() async {
                      await store.login(email.text.trim(), password.text);
                      password.clear();
                    }),
              child: const Text('Connexion'),
            ),
          ] else ...[
            if (index == 0) ...[
              if (portfolios.isEmpty)
                FilledButton(
                  onPressed: busy
                      ? null
                      : () => refresh(() async {
                          await store.api.post(
                            '/portfolios',
                            data: {
                              'name': 'Principal',
                              'currency': 'EUR',
                              'initial_capital': '1000',
                            },
                          );
                        }),
                  child: const Text(
                    'Créer un portefeuille de 1 000 EUR fictifs',
                  ),
                ),
              for (final p in portfolios)
                Card(
                  child: ListTile(
                    title: Text(p['name']),
                    subtitle: const Text('Solde disponible'),
                    trailing: Text(
                      '${p['available_balance']} ${p['currency']}',
                    ),
                  ),
                ),
              OutlinedButton.icon(
                onPressed: busy ? null : history,
                icon: const Icon(Icons.history),
                label: const Text('Historique'),
              ),
              const Text('Derniers tickets'),
              for (final t in data['tickets'] ?? []) ticketCard(t),
            ],
            if (index == 1 || index == 2) ...[
              if (results.isNotEmpty)
                simulationResults(
                  results,
                  () => setState(() {
                    results = [];
                    index = drafts.isEmpty ? 1 : 2;
                  }),
                )
              else if (index == 1) ...[
                if (matches.isNotEmpty || !training)
                  Wrap(
                    spacing: 5,
                    children: [
                      for (final mode in [true, false])
                        ChoiceChip(
                          label: Text(mode ? 'Entraînement' : 'Matchs à venir'),
                          selected: training == mode,
                          onSelected:
                              busy || picks.isNotEmpty || drafts.isNotEmpty
                              ? null
                              : (_) => setState(() => training = mode),
                        ),
                    ],
                  ),
                if (!training && matches.isEmpty)
                  const Text('Aucun match à venir.'),
                if (training)
                  TrainingMatches(
                    api: store.api,
                    filter: archive,
                    render: matchCard,
                  )
                else
                  for (final m in matches) matchCard(m),
              ] else
                workspace(portfolios),
            ],
            if (index == 2 || index == 0)
              for (final status in queue)
                ListTile(
                  leading: const Icon(Icons.sync_problem),
                  title: Text(status),
                ),
            if (index == 3) ...[
              if ((data['strategies'] ?? []).isEmpty)
                const Text('Créez une stratégie depuis le laboratoire web.'),
              for (final s in data['strategies'] ?? [])
                ListTile(
                  title: Text(s['name']),
                  subtitle: Text(
                    'Sélection ${jsonDecode(s['rules'])['selection']}',
                  ),
                ),
              for (final b in data['backtests'] ?? [])
                ListTile(
                  title: Text(b['status']),
                  subtitle: Text(b['created_at']),
                ),
            ],
            if (index == 4) ...[
              Text(email.text),
              if (data['verified'] == false)
                FilledButton(
                  onPressed: busy
                      ? null
                      : () => refresh(() async {
                          await store.api.post(
                            '/email/verification-notification',
                          );
                          info = 'Lien de confirmation envoyé.';
                        }),
                  child: const Text('Confirmer mon e-mail'),
                ),
              OutlinedButton.icon(
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => SecondaryHubScreen(api: store.api),
                    ),
                  );
                },
                icon: const Icon(Icons.emoji_events_outlined),
                label: const Text('Challenges, Notifications & Offre'),
              ),
              OutlinedButton(
                onPressed: busy ? null : () => refresh(store.logout),
                child: const Text('Déconnexion'),
              ),
            ],
          ],
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: index,
        onTap: (i) => setState(() {
          index = i;
        }),
        items: [
          for (int i = 0; i < sections.length; i++)
            BottomNavigationBarItem(icon: Icon(icons[i]), label: sections[i]),
        ],
      ),
    );
  }
}
