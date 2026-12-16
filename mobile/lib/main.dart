import 'dart:io';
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
import 'l10n/app_localizations.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final store = await LabStore.open();
  runApp(ProviderScope(child: BetlabMobileApp(store: store)));
  if (Platform.isAndroid) {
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
  final email = TextEditingController(),
      password = TextEditingController(),
      stake = TextEditingController(text: '10');
  final drafts = [<String, String>{}];
  final stakes = ['10'];
  int active = 0;
  final selectedMarkets = <String, String>{};
  bool instant = true;
  Map<String, String> get picks => drafts[active];

  void resetTickets() {
    drafts
      ..clear()
      ..add({});
    stakes
      ..clear()
      ..add('10');
    active = 0;
    stake.text = '10';
  }

  void addTickets(int count, {bool copy = false}) {
    final first = drafts.length;
    for (int i = 0; i < count; i++) {
      drafts.add(copy ? Map.of(picks) : {});
      stakes.add(copy ? stakes[active] : '10');
    }
    chooseTicket(first);
  }

  void chooseTicket(int i) {
    active = i;
    stake.text = stakes[i];
  }

  Widget matchCard(dynamic m) {
    const shortTitles = {
      'Résultat du match': '1X2',
      'Les deux équipes marquent': 'Les deux marquent',
      'Total de buts': 'Buts',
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
                  "${m['kickoff_at'].toString().substring(0, 16)} UTC · ${m['data_origin'] == 'synthetic_dev' ? 'Démo' : m['data_origin']}",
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
            for (final q in m['odds'])
              if (picks[m['uuid']] == q['uuid'] &&
                  !(grouped[market]?.contains(q) ?? false))
                Text(
                  "Choix actuel · ${selectionLabel(q['selection'], standalone: true)} × ${oddsText(q['odds'])}",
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
                      '${selectionLabel(q['selection'])} · ${oddsText(q['odds'])}',
                    ),
                    showCheckmark: false,
                    visualDensity: VisualDensity.compact,
                    materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    selected: picks[m['uuid']] == q['uuid'],
                    onSelected: busy
                        ? null
                        : (on) => setState(() {
                            if (on) {
                              picks[m['uuid']] = q['uuid'];
                            } else {
                              picks.remove(m['uuid']);
                            }
                          }),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget ticketCard(dynamic ticket) {
    const names = {
      'won': 'Gagné',
      'lost': 'Perdu',
      'validated': 'En attente',
      'cancelled': 'Annulé',
      'refunded': 'Remboursé',
    };
    final legs = ticket['total_odds'] == null
        ? []
        : jsonDecode(ticket['selections']);
    return Card(
      child: ListTile(
        title: Text(
          '${names[ticket['status']] ?? ticket['status']} · ${ticket['stake']} × ${oddsText(ticket['total_odds'] ?? '—')}',
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(ticket['created_at']),
            for (final leg in legs) ...[
              Text(
                "${leg['label']} · ${selectionLabel(leg['selection'], standalone: true)} × ${oddsText(leg['locked_odds'])}",
              ),
              if (leg['simulated_score'] != null)
                Text(
                  "Score fictif ${leg['simulated_score']['home_score']}–${leg['simulated_score']['away_score']} · ${names[leg['verdict']]}",
                ),
            ],
            if (ticket['payout'] != null)
              Text("Retour virtuel ${ticket['payout']}"),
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
    stake.dispose();
    super.dispose();
  }

  Future<void> read() async {
    final owner = store.owner;
    if (owner == null) {
      data = {};
      queue = [];
      resetTickets();
      wallet = null;
      return;
    }
    data = await store.db.read(owner) ?? {};
    final visible = {
      for (final m in data['matches'] ?? [])
        for (final q in m['odds']) q['uuid'],
    };
    if (drafts.any((d) => d.values.any((id) => !visible.contains(id)))) {
      for (final d in drafts) {
        d.removeWhere((_, id) => !visible.contains(id));
      }
      info =
          'Une cote a changé ou un match a commencé. Recomposez votre ticket.';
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
      await store.sync();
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
          const Chip(
            label: Text(
              'SIMULATION VIRTUELLE',
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
            ),
          ),
          if (connected)
            IconButton(
              onPressed: busy ? null : () => refresh(),
              icon: const Icon(Icons.sync),
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(18),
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
              const Text('Derniers tickets'),
              for (final t in data['tickets'] ?? []) ticketCard(t),
            ],
            if (index == 1 || index == 2)
              Wrap(
                spacing: 6,
                children: [
                  for (int i = 0; i < drafts.length; i++)
                    ChoiceChip(
                      label: Text('Ticket ${i + 1} · ${drafts[i].length}'),
                      selected: i == active,
                      onSelected: busy
                          ? null
                          : (_) => setState(() => chooseTicket(i)),
                    ),
                  TextButton(
                    onPressed: busy || drafts.length >= 50
                        ? null
                        : () => setState(() => addTickets(1)),
                    child: const Text('+ Nouveau ticket'),
                  ),
                  if (drafts.length <= 45)
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => setState(() => addTickets(5)),
                      child: const Text('+ 5 tickets'),
                    ),
                  if (picks.isNotEmpty && drafts.length < 50)
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => setState(() => addTickets(1, copy: true)),
                      child: Text('Dupliquer le ticket ${active + 1}'),
                    ),
                  if (drafts.length > 1)
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => setState(() {
                              drafts.removeAt(active);
                              stakes.removeAt(active);
                              chooseTicket(0);
                            }),
                      child: Text('Supprimer le ticket ${active + 1}'),
                    ),
                ],
              ),
            if (index == 1) ...[
              if (matches.isEmpty) const Text('Aucun match en cache.'),
              for (final m in matches) matchCard(m),
            ],
            if (index == 2) ...[
              if (portfolios.isNotEmpty)
                DropdownButton<String>(
                  value: wallet,
                  items: [
                    for (final p in portfolios)
                      DropdownMenuItem<String>(
                        value: p['uuid'],
                        child: Text(p['name']),
                      ),
                  ],
                  onChanged: busy
                      ? null
                      : (v) => setState(() {
                          wallet = v;
                        }),
                ),
              if (picks.isEmpty) const Text('Choisissez une cote dans Matchs.'),
              for (final m in matches)
                for (final q in m['odds'])
                  if (picks[m['uuid']] == q['uuid'])
                    Text(
                      '${m['home']} – ${m['away']} · ${selectionLabel(q['selection'], standalone: true)} × ${oddsText(q['odds'])}',
                    ),
              TextField(
                controller: stake,
                enabled: !busy,
                onChanged: (value) =>
                    stakes[active] = value.replaceAll(',', '.'),
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(labelText: 'Mise virtuelle'),
              ),
              SwitchListTile(
                value: instant,
                onChanged: busy ? null : (v) => setState(() => instant = v),
                title: Text(
                  instant
                      ? 'Simulation instantanée · scores fictifs aléatoires'
                      : 'Attendre les résultats officiels',
                ),
              ),
              FilledButton(
                onPressed: busy || wallet == null
                    ? null
                    : () {
                        for (int i = 0; i < drafts.length; i++) {
                          if (drafts[i].isEmpty ||
                              !RegExp(
                                r'^\d{1,9}(\.\d{1,2})?$',
                              ).hasMatch(stakes[i]) ||
                              !RegExp('[1-9]').hasMatch(stakes[i])) {
                            setState(() {
                              chooseTicket(i);
                              info =
                                  'Complétez le ticket ${i + 1} et vérifiez la mise.';
                            });
                            return;
                          }
                        }
                        if (!instant &&
                            data['features']?['combined_tickets_enabled'] !=
                                true &&
                            drafts.any((d) => d.length > 1)) {
                          setState(
                            () => info =
                                'Choisissez la simulation instantanée pour les combinés avec votre formule.',
                          );
                          return;
                        }
                        refresh(() async {
                          final batch = const Uuid().v4();
                          await store.db.transaction(() async {
                            for (int i = 0; i < drafts.length; i++) {
                              await store.db.enqueue(
                                store.owner!,
                                wallet!,
                                stakes[i],
                                drafts[i].values.toList(),
                                instant: instant,
                                batch: batch,
                              );
                            }
                          });
                          if (mounted) {
                            resetTickets();
                            index = 0;
                          }
                        });
                      },
                child: Text(
                  'Lancer la simulation · ${drafts.length} ticket(s)',
                ),
              ),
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
