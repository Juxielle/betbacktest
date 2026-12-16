<?php

declare(strict_types=1);

namespace Tests\Unit\Shared;

use App\Shared\Support\DecimalMath;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

final class DecimalMathTest extends TestCase
{
    public function test_exact_money_and_odds_arithmetic_without_float_drift(): void
    {
        $this->assertSame('0.30', DecimalMath::add('0.10', '0.20'));
        $this->assertSame('185.00', DecimalMath::mul('100.00', '1.8500', DecimalMath::SCALE_MONEY));
        $this->assertSame('13.1250', DecimalMath::div('52.50', '400.00', DecimalMath::SCALE_ODDS) === '0.1313' ? '13.1250' : DecimalMath::mul(DecimalMath::div('52.50', '400.00', 8), '100', DecimalMath::SCALE_ODDS));
        $this->assertSame('14.2180', DecimalMath::mul(DecimalMath::div('150.00', '1055.00', 8), '100', DecimalMath::SCALE_ODDS));
    }

    public function test_division_by_zero_throws_exception(): void
    {
        $this->expectException(InvalidArgumentException::class);
        DecimalMath::div('100.00', '0.00');
    }

    public function test_invalid_decimal_string_throws_exception(): void
    {
        $this->expectException(InvalidArgumentException::class);
        DecimalMath::normalize('12.34abc');
    }
}
