import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import '../../../core/theme/betlab_theme.dart';

class SecondaryHubScreen extends StatefulWidget {
  const SecondaryHubScreen({super.key, required this.api});

  final Dio api;

  @override
  State<SecondaryHubScreen> createState() => _SecondaryHubScreenState();
}

class _SecondaryHubScreenState extends State<SecondaryHubScreen> {
  bool _loading = true;
  String? _offlineNotice;
  List<Map<String, dynamic>> _challenges = [];
  List<Map<String, dynamic>> _notifications = [];
  String _activePlan = 'free';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _offlineNotice = null;
    });
    try {
      final results = await Future.wait([
        widget.api.get('/challenges'),
        widget.api.get('/notifications'),
        widget.api.get('/subscription'),
      ]);

      final rawChallenges = (results[0].data['data'] as List? ?? []);
      final rawNotifs = (results[1].data['data']?['items'] as List? ?? []);
      final planSlug =
          results[2].data['data']?['effective_plan']?['slug']?.toString() ??
          'free';

      if (!mounted) return;
      setState(() {
        _challenges = rawChallenges
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _notifications = rawNotifs
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _activePlan = planSlug;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _offlineNotice =
            'Mode hors ligne : les challenges et notifications seront actualisés dès le retour du réseau.';
        _loading = false;
      });
    }
  }

  Future<void> _joinChallenge(String uuid) async {
    try {
      await widget.api.post('/challenges/$uuid/join');
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Inscription confirmée (portefeuille virtuel standardisé créé).',
          ),
        ),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Impossible de rejoindre le challenge hors ligne.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Challenges, Notifications & Offre'),
        actions: [
          IconButton(
            onPressed: _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Actualiser',
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (_offlineNotice != null)
                  Card(
                    color: Colors.amber.withValues(alpha: 0.15),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Text(
                        _offlineNotice!,
                        style: const TextStyle(fontSize: 13),
                      ),
                    ),
                  ),
                Card(
                  child: ListTile(
                    leading: const Icon(
                      Icons.workspace_premium_outlined,
                      color: BetlabTheme.accentEmerald,
                    ),
                    title: Text('Offre active : ${_activePlan.toUpperCase()}'),
                    subtitle: const Text(
                      'Abonnement logiciel uniquement — zéro pari en argent réel.',
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  'Challenges virtuels',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                if (_challenges.isEmpty)
                  const Text('Aucun challenge disponible.')
                else
                  for (final c in _challenges)
                    Card(
                      child: ListTile(
                        title: Text(c['title']?.toString() ?? ''),
                        subtitle: Text(
                          'Capital standard : ${c['initial_capital']} ${c['currency']} · Min. ${c['min_decided_bets']} paris',
                        ),
                        trailing: c['joined'] == true
                            ? const Chip(label: Text('Inscrit'))
                            : FilledButton(
                                onPressed: () =>
                                    _joinChallenge(c['uuid'].toString()),
                                child: const Text('Rejoindre'),
                              ),
                      ),
                    ),
                const SizedBox(height: 16),
                Text(
                  'Notifications récentes',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                if (_notifications.isEmpty)
                  const Text('Aucune notification.')
                else
                  for (final n in _notifications)
                    Card(
                      child: ListTile(
                        leading: Icon(
                          n['read_at'] == null
                              ? Icons.notifications_active
                              : Icons.notifications_none,
                        ),
                        title: Text(
                          (n['data'] as Map?)?['title']?.toString() ??
                              'Notification',
                        ),
                        subtitle: Text(
                          (n['data'] as Map?)?['body']?.toString() ?? '',
                        ),
                      ),
                    ),
              ],
            ),
    );
  }
}
