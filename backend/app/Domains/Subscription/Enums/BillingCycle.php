<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Enums;

enum BillingCycle: string
{
    case FREE = 'free';
    case MONTHLY = 'monthly';
    case YEARLY = 'yearly';
}
