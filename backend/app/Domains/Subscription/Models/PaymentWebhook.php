<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class PaymentWebhook extends Model
{
    protected $fillable = [
        'uuid',
        'provider_code',
        'external_event_id',
        'event_type',
        'signature_valid',
        'payload',
        'status',
        'error_message',
        'processed_at',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $webhook): void {
            if (empty($webhook->uuid)) {
                $webhook->uuid = (string) Str::uuid();
            }
        });
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'signature_valid' => 'boolean',
            'payload' => 'array',
            'processed_at' => 'datetime',
        ];
    }
}
