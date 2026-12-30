<?php

declare(strict_types=1);

namespace App\Domains\Backtesting;

use App\Domains\Simulation\Account;
use App\Domains\Subscription\Services\EntitlementService;
use App\Models\User;
use App\Shared\Http\ApiResponse as Api;
use App\Shared\Support\DecimalMath as D;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

final class ComparisonController
{
    public function __construct(
        private readonly Engine $engine,
        private readonly EntitlementService $plans,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $rows = DB::table('strategy_comparisons')
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(25)
            ->get(['uuid', 'name', 'strategy_uuids', 'parameters', 'result_snapshot', 'created_at'])
            ->map(static fn (object $row): array => [
                'uuid' => (string) $row->uuid,
                'name' => (string) $row->name,
                'strategy_uuids' => json_decode((string) $row->strategy_uuids, true),
                'parameters' => json_decode((string) $row->parameters, true),
                'result' => json_decode((string) $row->result_snapshot, true),
                'created_at' => (string) $row->created_at,
            ])
            ->all();

        return Api::success($rows);
    }

    public function compare(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->plans->assertFeature($user, 'strategy_comparison_enabled');

        $allowedOrigins = app()->environment('local', 'testing')
            ? ['verified_historical', 'synthetic_dev']
            : ['verified_historical'];

        /** @var array{name?: string, strategy_uuids: list<string>, from: string, to: string, initial_capital: string, data_origin: string} $data */
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'strategy_uuids' => ['required', 'array', 'min:2', 'max:5'],
            'strategy_uuids.*' => ['required', 'uuid', 'distinct'],
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'initial_capital' => ['required', 'string', 'regex:/^\d{1,9}(\.\d{1,2})?$/', 'numeric', 'gt:0'],
            'data_origin' => ['required', Rule::in($allowedOrigins)],
        ]);

        $strategies = Account::owned($user, 'strategies')
            ->whereIn('uuid', $data['strategy_uuids'])
            ->get(['id', 'uuid', 'name', 'rules']);

        abort_if($strategies->count() !== count($data['strategy_uuids']), 404, 'Une ou plusieurs stratégies sont introuvables.');

        $limit = min(50000, max(500, $this->plans->getQuota($user, 'max_backtest_matches')));
        $asOf = now()->utc()->toDateTimeString();

        $series = [];
        foreach ($strategies as $strategy) {
            /** @var array<string, mixed> $rules */
            $rules = json_decode((string) $strategy->rules, true) ?? [];
            $sim = $this->engine->simulate([
                'rules' => $rules,
                'from' => $data['from'],
                'to' => $data['to'],
                'initial_capital' => $data['initial_capital'],
                'walk_forward' => false,
                'data_origin' => $data['data_origin'],
                'as_of' => $asOf,
                'limit' => $limit,
            ]);

            /** @var list<array{odds: string, status: string}> $bets */
            $bets = $sim['bets'];
            $oddsStats = $this->computeOddsAndStreaks($bets);

            $series[] = [
                'strategy_uuid' => (string) $strategy->uuid,
                'strategy_name' => (string) $strategy->name,
                'selection' => (string) ($rules['selection'] ?? ''),
                'decided_bets' => (int) $sim['decided_bets'],
                'won_bets' => (int) $sim['won_bets'],
                'lost_bets' => (int) $sim['lost_bets'],
                'refunded_bets' => (int) $sim['refunded_bets'],
                'win_rate_pct' => $sim['win_rate_pct'],
                'net_profit' => (string) $sim['net_profit'],
                'roi_pct' => $sim['roi_pct'],
                'yield_pct' => $sim['yield_pct'],
                'max_drawdown' => (string) $sim['max_drawdown'],
                'max_drawdown_pct' => (string) $sim['max_drawdown_pct'],
                'avg_odds' => $oddsStats['avg_odds'],
                'min_odds' => $oddsStats['min_odds'],
                'max_odds' => $oddsStats['max_odds'],
                'longest_winning_streak' => $oddsStats['longest_winning_streak'],
                'longest_losing_streak' => $oddsStats['longest_losing_streak'],
                'equity_curve' => $sim['equity_curve'],
                'warnings' => $sim['warnings'],
            ];
        }

        $snapshot = [
            'period' => ['from' => $data['from'], 'to' => $data['to']],
            'initial_capital' => D::normalize($data['initial_capital']),
            'data_origin' => $data['data_origin'],
            'ranking_note' => 'Ne jamais évaluer une stratégie sur son seul taux de réussite : analyser conjointement le nombre de paris, le Yield, le ROI et le drawdown maximal.',
            'disclaimer' => 'Performances historiques virtuelles uniquement — aucune garantie de résultats futurs.',
            'strategies' => $series,
        ];

        $uuid = (string) Str::uuid();
        $name = $data['name'] ?? ('Comparaison '.$data['from'].' -> '.$data['to']);

        DB::table('strategy_comparisons')->insert([
            'uuid' => $uuid,
            'user_id' => $user->id,
            'name' => $name,
            'strategy_uuids' => json_encode($data['strategy_uuids'], JSON_THROW_ON_ERROR),
            'parameters' => json_encode([
                'from' => $data['from'],
                'to' => $data['to'],
                'initial_capital' => D::normalize($data['initial_capital']),
                'data_origin' => $data['data_origin'],
            ], JSON_THROW_ON_ERROR),
            'result_snapshot' => json_encode($snapshot, JSON_THROW_ON_ERROR),
            'created_at' => now()->utc(),
            'updated_at' => now()->utc(),
        ]);

        return Api::success([
            'uuid' => $uuid,
            'name' => $name,
            'result' => $snapshot,
        ], 201);
    }

    public function export(Request $request, string $uuid): Response|JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->plans->assertFeature($user, 'export_reports_enabled');

        $row = Account::owned($user, 'backtests')->where('uuid', $uuid)->firstOrFail();
        $format = strtolower((string) $request->query('format', 'json'));
        /** @var array<string, mixed> $report */
        $report = $row->report ? (json_decode((string) $row->report, true) ?? []) : [];
        /** @var array<string, mixed> $parameters */
        $parameters = json_decode((string) $row->parameters, true) ?? [];

        if ($format === 'csv') {
            $lines = [
                '# BETLAB VIRTUAL BACKTEST EXPORT — ZERO REAL MONEY — PAST PERFORMANCE DOES NOT GUARANTEE FUTURE RESULTS',
                'match_id,odds_snapshot_id,kickoff_at,result_at,odds,stake,status,payout',
            ];
            /** @var list<array<string, mixed>> $bets */
            $bets = is_array($report['bets'] ?? null) ? $report['bets'] : [];
            foreach ($bets as $bet) {
                $lines[] = implode(',', [
                    (string) ($bet['match_id'] ?? ''),
                    (string) ($bet['odds_snapshot_id'] ?? ''),
                    (string) ($bet['kickoff_at'] ?? ''),
                    (string) ($bet['result_at'] ?? ''),
                    (string) ($bet['odds'] ?? ''),
                    (string) ($bet['stake'] ?? ''),
                    (string) ($bet['status'] ?? ''),
                    (string) ($bet['payout'] ?? ''),
                ]);
            }

            return response(implode("\n", $lines)."\n", 200, [
                'Content-Type' => 'text/csv; charset=UTF-8',
                'Content-Disposition' => 'attachment; filename="betlab-backtest-'.$uuid.'.csv"',
            ]);
        }

        return Api::success([
            'uuid' => $uuid,
            'status' => (string) $row->status,
            'disclaimer' => 'Simulation virtuelle uniquement. Les performances historiques ne garantissent pas les résultats futurs.',
            'parameters' => $parameters,
            'report' => $report,
        ]);
    }

    public function analyticsOverview(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $portfolioUuid = $request->query('portfolio_uuid');
        $days = (int) $request->query('days', '0');

        $portfolioQuery = Account::owned($user, 'portfolios')->orderBy('id');
        if (is_string($portfolioUuid) && $portfolioUuid !== '') {
            $portfolioQuery->where('uuid', $portfolioUuid);
        }
        $portfolio = $portfolioQuery->first();

        if ($portfolio === null) {
            return Api::success([
                'portfolio' => null,
                'kpis' => Metrics::summarize([], '0.00') + [
                    'avg_odds' => null,
                    'min_odds' => null,
                    'max_odds' => null,
                    'longest_winning_streak' => 0,
                    'longest_losing_streak' => 0,
                    'gross_virtual_winnings' => '0.00',
                    'total_tickets' => 0,
                ],
                'by_status' => [],
                'by_odds_bucket' => [],
                'by_month' => [],
            ]);
        }

        $ticketsQuery = DB::table('tickets as t')
            ->leftJoin('ticket_settlements as s', function ($join): void {
                $join->on('s.ticket_id', '=', 't.id')
                    ->whereRaw('s.version = (SELECT MAX(s2.version) FROM ticket_settlements s2 WHERE s2.ticket_id = t.id)');
            })
            ->where('t.portfolio_id', $portfolio->id)
            ->orderBy('t.id');

        if ($days > 0) {
            $ticketsQuery->where('t.created_at', '>=', now()->utc()->subDays($days));
        }

        $rows = $ticketsQuery->get([
            't.uuid',
            't.status as ticket_status',
            't.stake',
            't.total_odds',
            't.created_at',
            's.status as settled_status',
            's.payout',
            's.created_at as settled_at',
        ]);

        $settledBets = [];
        $statusCounts = [];
        $buckets = [
            '<1.50' => ['bets' => 0, 'won' => 0, 'staked' => '0.00', 'profit' => '0.00'],
            '1.50-1.99' => ['bets' => 0, 'won' => 0, 'staked' => '0.00', 'profit' => '0.00'],
            '2.00-2.99' => ['bets' => 0, 'won' => 0, 'staked' => '0.00', 'profit' => '0.00'],
            '3.00+' => ['bets' => 0, 'won' => 0, 'staked' => '0.00', 'profit' => '0.00'],
        ];
        $months = [];
        $grossWins = '0.00';

        foreach ($rows as $row) {
            $status = (string) ($row->settled_status ?? $row->ticket_status);
            $statusCounts[$status] = ($statusCounts[$status] ?? 0) + 1;

            if ($row->settled_status === null) {
                continue;
            }

            $stake = D::normalize((string) $row->stake);
            $payout = D::normalize((string) ($row->payout ?? '0.00'));
            $odds = D::normalize((string) ($row->total_odds ?? '1.0000'), 4);
            $settledBets[] = [
                'status' => $status,
                'stake' => $stake,
                'payout' => $payout,
                'odds' => $odds,
            ];

            if ($status === 'won') {
                $grossWins = D::add($grossWins, $payout);
            }

            if ($status === 'won' || $status === 'lost') {
                $pnl = D::sub($payout, $stake);
                $bucketKey = match (true) {
                    D::comp($odds, '1.5000') < 0 => '<1.50',
                    D::comp($odds, '2.0000') < 0 => '1.50-1.99',
                    D::comp($odds, '3.0000') < 0 => '2.00-2.99',
                    default => '3.00+',
                };
                $buckets[$bucketKey]['bets']++;
                if ($status === 'won') {
                    $buckets[$bucketKey]['won']++;
                }
                $buckets[$bucketKey]['staked'] = D::add($buckets[$bucketKey]['staked'], $stake);
                $buckets[$bucketKey]['profit'] = D::add($buckets[$bucketKey]['profit'], $pnl);

                $monthKey = substr((string) ($row->settled_at ?? $row->created_at), 0, 7);
                if (! isset($months[$monthKey])) {
                    $months[$monthKey] = ['month' => $monthKey, 'bets' => 0, 'won' => 0, 'staked' => '0.00', 'net_profit' => '0.00'];
                }
                $months[$monthKey]['bets']++;
                if ($status === 'won') {
                    $months[$monthKey]['won']++;
                }
                $months[$monthKey]['staked'] = D::add($months[$monthKey]['staked'], $stake);
                $months[$monthKey]['net_profit'] = D::add($months[$monthKey]['net_profit'], $pnl);
            }
        }

        $summary = Metrics::summarize($settledBets, (string) $portfolio->initial_capital);
        $oddsStats = $this->computeOddsAndStreaks($settledBets);

        $bucketOutput = [];
        foreach ($buckets as $label => $b) {
            $bucketOutput[] = [
                'bucket' => $label,
                'bets' => $b['bets'],
                'won' => $b['won'],
                'staked' => $b['staked'],
                'net_profit' => $b['profit'],
                'yield_pct' => Metrics::percent($b['profit'], $b['staked']),
            ];
        }

        return Api::success([
            'portfolio' => [
                'uuid' => (string) $portfolio->uuid,
                'name' => (string) $portfolio->name,
                'currency' => (string) $portfolio->currency,
                'initial_capital' => (string) $portfolio->initial_capital,
                'available_balance' => (string) $portfolio->available_balance,
            ],
            'kpis' => $summary + $oddsStats + [
                'gross_virtual_winnings' => $grossWins,
                'total_tickets' => $rows->count(),
            ],
            'by_status' => $statusCounts,
            'by_odds_bucket' => $bucketOutput,
            'by_month' => array_values($months),
        ]);
    }

    /**
     * @param  list<array{odds: string, status: string}>  $bets
     * @return array{avg_odds: ?string, min_odds: ?string, max_odds: ?string, longest_winning_streak: int, longest_losing_streak: int}
     */
    private function computeOddsAndStreaks(array $bets): array
    {
        $oddsSum = '0.0000';
        $oddsCount = 0;
        $minOdds = null;
        $maxOdds = null;
        $curWin = $maxWin = $curLoss = $maxLoss = 0;

        foreach ($bets as $bet) {
            $status = $bet['status'];
            if ($status === 'void' || $status === 'refunded' || $status === 'cancelled') {
                continue;
            }

            $odds = D::normalize($bet['odds'], 4);
            $oddsSum = D::add($oddsSum, $odds, 4);
            $oddsCount++;
            if ($minOdds === null || D::comp($odds, $minOdds) < 0) {
                $minOdds = $odds;
            }
            if ($maxOdds === null || D::comp($odds, $maxOdds) > 0) {
                $maxOdds = $odds;
            }

            if ($status === 'won') {
                $curWin++;
                $curLoss = 0;
                $maxWin = max($maxWin, $curWin);
            } else {
                $curLoss++;
                $curWin = 0;
                $maxLoss = max($maxLoss, $curLoss);
            }
        }

        return [
            'avg_odds' => $oddsCount > 0 ? D::div($oddsSum, (string) $oddsCount, 4) : null,
            'min_odds' => $minOdds,
            'max_odds' => $maxOdds,
            'longest_winning_streak' => $maxWin,
            'longest_losing_streak' => $maxLoss,
        ];
    }
}
