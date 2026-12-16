<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Shared\Support\DecimalMath as D;

final class Staking
{
    /** @return array<string,mixed> */
    public static function rules(): array
    {
        $number = ['string', 'regex:/^\d{1,10}(\.\d{1,6})?$/', 'numeric', 'gt:0'];

        return [
            'method' => 'required|in:fixed,flat,percentage,custom,proportional,fractional_kelly',
            'fixed_amount' => ['required_if:method,fixed', ...$number],
            'stake' => ['required_if:method,custom', ...$number],
            'unit_value' => ['required_if:method,flat', ...$number],
            'units' => ['integer', 'min:1', 'max:10000'],
            'percentage' => ['required_if:method,percentage', ...$number, 'max:100'],
            'target_value' => ['required_if:method,proportional', ...$number],
            'target_profit_mode' => 'in:fixed_profit,pct_bankroll',
            'estimated_probability' => ['required_if:method,fractional_kelly', ...$number, 'max:1'],
            'kelly_fraction' => [...$number, 'max:0.5'],
            'max_stake_percent' => [...$number, 'max:100'],
            'min_stake' => $number, 'max_stake' => $number,
        ];
    }

    /** @param array<string,mixed> $values */
    public static function calculate(array $values, string $balance, string $odds): string
    {
        $method = $values['method'];
        $margin = bcsub($odds, '1', 8);
        $percent = fn (string $rate): string => bcdiv(bcmul($balance, $rate, 12), '100', 12);
        $raw = match ($method) {
            'fixed' => $values['fixed_amount'],
            'flat' => bcmul($values['unit_value'], (string) ($values['units'] ?? 1), 12),
            'percentage' => $percent($values['percentage']),
            'custom' => $values['stake'],
            'proportional' => bcdiv(($values['target_profit_mode'] ?? 'fixed_profit') === 'pct_bankroll' ? $percent($values['target_value']) : $values['target_value'], $margin, 12),
            'fractional_kelly' => bcdiv(bcmul(bcmul($balance, $values['kelly_fraction'] ?? '0.25', 12), bcsub(bcmul($values['estimated_probability'], $odds, 12), '1', 12), 12), $margin, 12),
            default => throw new \InvalidArgumentException('Méthode inconnue'),
        };
        $ceiling = $percent($values['max_stake_percent'] ?? ($method === 'fractional_kelly' ? '10' : '100'));
        if (isset($values['max_stake']) && D::comp($values['max_stake'], $ceiling) < 0) {
            $ceiling = $values['max_stake'];
        }
        $ceiling = bcadd($ceiling, '0', 2);
        $floor = $values['min_stake'] ?? '0.01';
        if (D::comp($ceiling, $floor) < 0 || D::comp($raw, '0') <= 0) {
            return '0.00';
        }
        if (D::comp($raw, $floor) < 0) {
            $raw = $floor;
        }

        return D::normalize(D::comp($raw, $ceiling) > 0 ? $ceiling : $raw);
    }
}
