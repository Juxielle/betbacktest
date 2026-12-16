<?php

declare(strict_types=1);

namespace App\Domains\Backtesting;

use App\Shared\Support\DecimalMath as D;

final class Metrics
{
    public static function percent(string $num, string $den): ?string
    {
        return D::comp($den, '0') === 0 ? null : D::div(bcmul($num, '100', 8), $den);
    }

    /**
     * @param  array<int,array{stake:string,payout:string,status:string}>  $bets
     * @return array<string,mixed>
     */
    public static function summarize(array $bets, string $capital): array
    {
        $equity = $peak = $capital;
        $curve = [$capital];
        $won = $lost = $refund = 0;
        $risk = $volume = $drop = '0.00';
        $draw = '0.0000';
        foreach ($bets as $bet) {
            $volume = D::add($volume, $bet['stake']);
            if ($bet['status'] === 'void' || $bet['status'] === 'refunded' || $bet['status'] === 'cancelled') {
                $refund++;

                continue;
            }
            if ($bet['status'] === 'won') {
                $won++;
            } else {
                $lost++;
            }
            $risk = D::add($risk, $bet['stake']);
            $equity = D::add($equity, D::sub($bet['payout'], $bet['stake']));
            $curve[] = $equity;
            if (D::comp($equity, $peak) > 0) {
                $peak = $equity;
            }
            $loss = D::sub($peak, $equity);
            $pct = self::percent($loss, $peak);
            if (D::comp($loss, $drop) > 0) {
                $drop = $loss;
            }
            if ($pct !== null && D::comp($pct, $draw) > 0) {
                $draw = $pct;
            }
        }
        $profit = D::sub($equity, $capital);

        return ['net_profit' => $profit, 'equity_curve' => $curve, 'won_bets' => $won, 'lost_bets' => $lost, 'decided_bets' => $won + $lost, 'refunded_bets' => $refund, 'total_staked_all' => $volume, 'effective_staked' => $risk, 'yield_pct' => self::percent($profit, $risk), 'roi_pct' => self::percent($profit, $capital), 'win_rate_pct' => self::percent((string) $won, (string) ($won + $lost)), 'max_drawdown' => $drop, 'max_drawdown_pct' => $draw];
    }
}
