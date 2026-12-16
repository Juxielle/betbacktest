<?php

declare(strict_types=1);

namespace App\Domains\Backtesting;

use App\Domains\Simulation\Football;
use App\Shared\Support\DecimalMath as D;
use Illuminate\Support\Facades\DB;

final class Engine
{
    public function __construct(private Football $football) {}

    /**
     * @param  array<string,mixed>  $params
     * @return array<string,mixed>
     */
    public function simulate(array $params): array
    {
        $rules = $params['rules'];
        $stake = $rules['stake'];
        $capital = $params['initial_capital'];
        $query = DB::table('matches as m')->where('data_origin', $params['data_origin'])->whereBetween('kickoff_at', [$params['from'].' 00:00:00', $params['to'].' 23:59:59'])->whereColumn('result_at', '>=', 'kickoff_at')->where('result_at', '<=', $params['as_of'])->orderBy('kickoff_at')->orderBy('m.id')->limit($params['limit']);
        $price = DB::table('odds_snapshots as o')->whereColumn('o.match_id', 'm.id')->where('selection', $rules['selection'])->whereColumn('captured_at', '<', 'm.kickoff_at')->orderByDesc('captured_at')->limit(1);
        $query->leftJoin('odds_snapshots as q', 'q.id', '=', DB::raw('('.$price->select('id')->toSql().')'))->addBinding($price->getBindings(), 'join')->select('m.*', 'q.odds', 'q.uuid as snapshot', 'q.captured_at');
        $missing = $evaluated = $skipped = 0;
        $bets = [];
        $available = $capital;
        $pending = new \SplPriorityQueue;
        foreach ($query->cursor() as $m) {
            $evaluated++;
            if (! $m->snapshot) {
                $missing++;

                continue;
            }
            $odds = D::normalize((string) $m->odds, 4);
            if (D::comp($odds, $rules['min_odds']) < 0 || D::comp($odds, $rules['max_odds']) > 0) {
                continue;
            }
            if (! Conditions::accepts($rules, $odds, $m->home, $m->away, $m->kickoff_at)) {
                continue;
            }
            while (! $pending->isEmpty() && $pending->top()['result_at'] < $m->kickoff_at) {
                $available = D::add($available, $pending->extract()['payout']);
            }
            if (D::comp($available, $stake) < 0) {
                $skipped++;

                continue;
            }
            $available = D::sub($available, $stake);
            $status = $this->football->evaluate($m, $rules['selection']);
            $payout = match ($status) {
                'won' => D::mul($odds, $stake),'lost' => '0.00','void' => $stake,
                default => throw new \DomainException('Résultat incomplet'),
            };
            $bet = ['match_id' => $m->uuid, 'odds_snapshot_id' => $m->snapshot, 'captured_at' => $m->captured_at, 'kickoff_at' => $m->kickoff_at, 'result_at' => $m->result_at, 'odds' => $odds, 'stake' => $stake, 'status' => $status, 'payout' => $payout];
            $pending->insert($bet, -strtotime($m->result_at));
            $bets[] = $bet;
        }
        $warnings = [];
        $windows = [];
        if ($params['walk_forward'] && count($bets) >= 3) {
            $size = (int) ceil(count($bets) / 3);
            for ($i = $size; $i < count($bets); $i += $size) {
                $train = array_filter(array_slice($bets, 0, $i), fn ($bet) => $bet['result_at'] < $bets[$i]['kickoff_at']);
                $test = array_slice($bets, $i, $size);
                $a = Metrics::summarize($train, $capital)['yield_pct'];
                $b = Metrics::summarize($test, $capital)['yield_pct'];
                if ($a !== null && $b !== null && D::comp($a, '0') > 0 && D::comp($b, bcmul($a, '0.5', 6)) < 0) {
                    $warnings[] = 'OVERFITTING_RISK';
                }
                $windows[] = ['start' => $bets[$i]['kickoff_at'], 'train_size' => count($train), 'test_size' => count($test), 'in_sample_yield' => $a, 'out_of_sample_yield' => $b];
            }
        }
        usort($bets, fn ($a, $b) => strcmp($a['result_at'], $b['result_at']));
        $metrics = Metrics::summarize($bets, $capital);
        if ($metrics['decided_bets'] < (int) config('betlab.backtesting.min_sample_size_warning', 30)) {
            $warnings[] = 'LOW_SAMPLE_SIZE';
        }

        return $metrics + ['evaluated' => $evaluated, 'missing_odds_count' => $missing, 'insufficient_balance_count' => $skipped, 'data_origins' => [$params['data_origin'] => $evaluated], 'bets' => $bets, 'windows' => $windows, 'warnings' => array_values(array_unique($warnings))];
    }
}
