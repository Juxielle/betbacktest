<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Enums;

enum SubscriptionStatus: string
{
    case TRIALING = 'trialing';
    case ACTIVE = 'active';
    case PAST_DUE = 'past_due';
    case CANCELLED = 'cancelled';
    case EXPIRED = 'expired';
    case INCOMPLETE = 'incomplete';

    public function grantsAccess(): bool
    {
        return match ($this) {
            self::TRIALING, self::ACTIVE, self::PAST_DUE => true,
            self::CANCELLED, self::EXPIRED, self::INCOMPLETE => false,
        };
    }
}
