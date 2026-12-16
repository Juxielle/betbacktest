<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentProvider extends Model
{
    protected $fillable = [
        'code',
        'name',
        'is_active',
        'supported_currencies',
        'config_meta',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'supported_currencies' => 'array',
            'config_meta' => 'array',
        ];
    }
}
