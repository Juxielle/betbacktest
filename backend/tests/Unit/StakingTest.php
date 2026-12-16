<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Domains\Simulation\Staking;
use PHPUnit\Framework\TestCase;

final class StakingTest extends TestCase
{
    public function test_bounded_staking_methods(): void
    {
        foreach ([
            ['fixed', ['fixed_amount' => '25'], '25.00'],
            ['flat', ['units' => 2, 'unit_value' => '10'], '20.00'],
            ['percentage', ['percentage' => '2.50'], '30.00'],
            ['proportional', ['target_value' => '24'], '20.00'],
            ['fractional_kelly', ['estimated_probability' => '0.52'], '36.00'],
            ['fractional_kelly', ['estimated_probability' => '0.25', 'min_stake' => '5'], '0.00'],
            ['custom', ['stake' => '2000'], '1200.00'],
            ['custom', ['stake' => '250', 'max_stake_percent' => '5'], '60.00'],
        ] as [$method,$values,$amount]) {
            $this->assertSame($amount, Staking::calculate(['method' => $method] + $values, '1200.00', '2.2000'));
        }
    }
}
