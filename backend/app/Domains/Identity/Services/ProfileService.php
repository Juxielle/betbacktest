<?php

declare(strict_types=1);

namespace App\Domains\Identity\Services;

use App\Domains\Identity\Models\UserDevice;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

final class ProfileService
{
    /**
     * @param  array<string, mixed>  $payload
     */
    public function updateProfile(User $user, array $payload): User
    {
        return DB::transaction(function () use ($user, $payload): User {
            $userFields = array_intersect_key($payload, array_flip(['name', 'locale', 'timezone']));
            if ($userFields !== []) {
                $user->fill($userFields)->save();
            }

            $profileFields = array_intersect_key(
                $payload,
                array_flip(['first_name', 'last_name', 'display_name', 'country_code', 'avatar_url', 'bio', 'experience_level']),
            );

            $user->profile()->updateOrCreate(['user_id' => $user->id], $profileFields);

            return $user->fresh(['profile', 'preferences', 'roles']) ?? $user;
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function updatePreferences(User $user, array $payload): User
    {
        $prefFields = array_intersect_key(
            $payload,
            array_flip([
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
            ]),
        );

        $user->preferences()->updateOrCreate(['user_id' => $user->id], $prefFields);

        return $user->fresh(['profile', 'preferences', 'roles']) ?? $user;
    }

    public function revokeDevice(User $user, string $deviceUuid): bool
    {
        $device = UserDevice::query()
            ->where('user_id', $user->id)
            ->where('uuid', $deviceUuid)
            ->first();

        if ($device === null) {
            return false;
        }

        DB::transaction(function () use ($device): void {
            if ($device->personal_access_token_id !== null) {
                PersonalAccessToken::query()->where('id', $device->personal_access_token_id)->delete();
            }

            $device->forceFill([
                'revoked_at' => now('UTC'),
                'personal_access_token_id' => null,
            ])->save();
        });

        return true;
    }
}
