<?php

declare(strict_types=1);

namespace App\Shared\Enums;

enum DataOrigin: string
{
    case VERIFIED_HISTORICAL = 'verified_historical';
    case LIVE_PROVIDER = 'live_provider';
    case SYNTHETIC_DEV = 'synthetic_dev';
    case UNAVAILABLE = 'unavailable';

    public function isSynthetic(): bool
    {
        return $this === self::SYNTHETIC_DEV;
    }

    public function isTrustedForBacktest(): bool
    {
        return $this === self::VERIFIED_HISTORICAL;
    }
}
