<?php

declare(strict_types=1);

namespace App\Domains\Identity\Models;

use App\Domains\Identity\Enums\DevicePlatform;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property DevicePlatform $platform
 * @property Carbon|null $last_seen_at
 * @property Carbon|null $revoked_at
 */
class UserDevice extends Model
{
    protected $fillable = [
        'uuid',
        'user_id',
        'device_uuid',
        'device_name',
        'platform',
        'app_version',
        'push_token',
        'personal_access_token_id',
        'last_seen_at',
        'revoked_at',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $device): void {
            if (empty($device->uuid)) {
                $device->uuid = (string) Str::uuid();
            }
        });
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'platform' => DevicePlatform::class,
            'last_seen_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
