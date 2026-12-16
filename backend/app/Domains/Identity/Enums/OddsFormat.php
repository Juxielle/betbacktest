<?php

declare(strict_types=1);

namespace App\Domains\Identity\Enums;

enum OddsFormat: string
{
    case DECIMAL = 'decimal';
    case FRACTIONAL = 'fractional';
    case AMERICAN = 'american';
}
