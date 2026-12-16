<?php

declare(strict_types=1);

namespace App\Domains\Identity\Models;

use App\Domains\Identity\Enums\OddsFormat;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** @property OddsFormat $odds_format */
class UserPreference extends Model
{
    protected $fillable = [
        'user_id',
        'locale',
        'timezone',
        'display_currency',
        'odds_format',
        'default_staking_method',
        'notification_channels',
        'notifications_email',
        'notifications_push',
        'notifications_in_app',
        'quiet_hours_start',
        'quiet_hours_end',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'odds_format' => OddsFormat::class,
            'notification_channels' => 'array',
            'notifications_email' => 'boolean',
            'notifications_push' => 'boolean',
            'notifications_in_app' => 'boolean',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
