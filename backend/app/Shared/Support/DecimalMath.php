<?php

declare(strict_types=1);

namespace App\Shared\Support;

use InvalidArgumentException;

/**
 * Exact arbitrary-precision decimal arithmetic helper using BCMath.
 * Prevents IEEE-754 floating-point drift on virtual bankroll balances,
 * stakes (scale 2), odds, and KPI rates (scale 4).
 */
final class DecimalMath
{
    public const int SCALE_MONEY = 2;

    public const int SCALE_ODDS = 4;

    public const int SCALE_INTERNAL = 8;

    public static function normalize(string|int $value, int $scale = self::SCALE_MONEY): string
    {
        $str = trim((string) $value);
        if (! preg_match('/^-?\d+(\.\d+)?$/', $str)) {
            throw new InvalidArgumentException("Invalid decimal value: {$str}");
        }

        return self::roundHalfUp($str, $scale);
    }

    public static function add(string $a, string $b, int $scale = self::SCALE_MONEY): string
    {
        return self::roundHalfUp(bcadd($a, $b, self::SCALE_INTERNAL), $scale);
    }

    public static function sub(string $a, string $b, int $scale = self::SCALE_MONEY): string
    {
        return self::roundHalfUp(bcsub($a, $b, self::SCALE_INTERNAL), $scale);
    }

    public static function mul(string $a, string $b, int $scale = self::SCALE_MONEY): string
    {
        return self::roundHalfUp(bcmul($a, $b, self::SCALE_INTERNAL), $scale);
    }

    public static function div(string $a, string $b, int $scale = self::SCALE_ODDS): string
    {
        if (bccomp($b, '0', self::SCALE_INTERNAL) === 0) {
            throw new InvalidArgumentException('Division by zero in DecimalMath::div');
        }

        return self::roundHalfUp(bcdiv($a, $b, self::SCALE_INTERNAL), $scale);
    }

    public static function comp(string $a, string $b, int $scale = self::SCALE_INTERNAL): int
    {
        return bccomp($a, $b, $scale);
    }

    public static function roundHalfUp(string $value, int $scale): string
    {
        $negative = str_starts_with($value, '-');
        $abs = $negative ? substr($value, 1) : $value;
        $factor = '0.'.str_repeat('0', $scale).'5';
        $rounded = bcadd($abs, $factor, $scale);

        if ($negative && bccomp($rounded, '0', $scale) !== 0) {
            return '-'.$rounded;
        }

        return $rounded;
    }
}
