<?php

declare(strict_types=1);

namespace App\Domains\Identity\Services;

use App\Domains\Identity\Enums\DevicePlatform;
use App\Domains\Identity\Enums\OddsFormat;
use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Enums\UserStatus;
use App\Domains\Identity\Models\Role;
use App\Domains\Identity\Models\UserDevice;
use App\Domains\Identity\Models\UserPreference;
use App\Domains\Identity\Models\UserProfile;
use App\Domains\Subscription\Enums\BillingCycle;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Models\Subscription;
use App\Models\User;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Contracts\HasAbilities;
use Laravel\Sanctum\PersonalAccessToken;

final class AuthService
{
    /**
     * @param  array<string, mixed>  $data
     * @return array{user: User, token: ?string, device: ?UserDevice}
     */
    public function register(array $data): array
    {
        return DB::transaction(function () use ($data): array {
            $now = now()->utc();
            $locale = (string) ($data['locale'] ?? config('betlab.default_locale', 'fr'));
            $timezone = (string) ($data['timezone'] ?? 'UTC');

            $user = User::query()->create([
                'name' => (string) $data['name'],
                'email' => strtolower(trim((string) $data['email'])),
                'password' => (string) $data['password'],
                'status' => UserStatus::ACTIVE,
                'locale' => $locale,
                'timezone' => $timezone,
                'last_login_at' => $now,
            ]);

            UserProfile::query()->create([
                'user_id' => $user->id,
                'first_name' => $data['first_name'] ?? null,
                'last_name' => $data['last_name'] ?? null,
                'display_name' => $data['display_name'] ?? (string) $data['name'],
                'country_code' => isset($data['country_code']) ? strtoupper((string) $data['country_code']) : null,
                'experience_level' => (string) ($data['experience_level'] ?? 'beginner'),
                'accepted_terms_at' => $now,
                'accepted_virtual_disclaimer_at' => $now,
            ]);

            UserPreference::query()->create([
                'user_id' => $user->id,
                'locale' => $locale,
                'timezone' => $timezone,
                'display_currency' => strtoupper((string) ($data['display_currency'] ?? config('betlab.default_currency', 'EUR'))),
                'odds_format' => OddsFormat::DECIMAL,
                'default_staking_method' => 'fixed',
                'notification_channels' => ['in_app' => true, 'email' => true, 'push' => true],
            ]);

            $userRole = Role::query()->where('slug', RoleSlug::USER->value)->first();
            if ($userRole !== null) {
                $user->roles()->attach($userRole->id, ['assigned_at' => $now]);
            }

            $defaultPlan = Plan::query()->where('is_default', true)->first();
            if ($defaultPlan !== null) {
                Subscription::query()->create([
                    'user_id' => $user->id,
                    'plan_id' => $defaultPlan->id,
                    'status' => SubscriptionStatus::ACTIVE,
                    'billing_cycle' => BillingCycle::FREE,
                    'current_period_start' => $now,
                ]);
            }

            [$token, $device] = ($data['browser_session'] ?? false) ? [null, null] : $this->issueDeviceToken($user, $data);

            return [
                'user' => $user->load(['profile', 'preferences', 'roles']),
                'token' => $token,
                'device' => $device,
            ];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{user: User, token: ?string, device: ?UserDevice}
     *
     * @throws AuthenticationException
     */
    public function login(array $data): array
    {
        $email = strtolower(trim((string) $data['email']));
        $user = User::query()->where('email', $email)->first();

        if ($user === null || ! Hash::check((string) $data['password'], (string) $user->password)) {
            throw new AuthenticationException('AUTH_INVALID_CREDENTIALS');
        }

        if ($user->status !== UserStatus::ACTIVE) {
            throw new AuthenticationException('AUTH_ACCOUNT_RESTRICTED');
        }

        return DB::transaction(function () use ($user, $data): array {
            $user->forceFill(['last_login_at' => now()->utc()])->save();
            [$token, $device] = ($data['browser_session'] ?? false) ? [null, null] : $this->issueDeviceToken($user, $data);

            return [
                'user' => $user->load(['profile', 'preferences', 'roles']),
                'token' => $token,
                'device' => $device,
            ];
        });
    }

    public function logoutCurrentToken(User $user): void
    {
        $this->revokeDeviceToken($user, $user->currentAccessToken());
    }

    private function revokeDeviceToken(User $user, ?HasAbilities $token): void
    {
        if ($token instanceof PersonalAccessToken) {
            UserDevice::query()
                ->where('user_id', $user->id)
                ->where('personal_access_token_id', $token->id)
                ->update([
                    'revoked_at' => now()->utc(),
                    'personal_access_token_id' => null,
                ]);

            $token->delete();
        }
    }

    public function logoutAllDevices(User $user): void
    {
        UserDevice::query()
            ->where('user_id', $user->id)
            ->whereNull('revoked_at')
            ->update([
                'revoked_at' => now()->utc(),
                'personal_access_token_id' => null,
            ]);

        $user->tokens()->delete();
    }

    public function updatePassword(User $user, string $currentPassword, string $newPassword): bool
    {
        if (! Hash::check($currentPassword, (string) $user->password)) {
            return false;
        }

        $user->forceFill(['password' => $newPassword])->save();

        return true;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{0: string, 1: UserDevice}
     */
    private function issueDeviceToken(User $user, array $data): array
    {
        $deviceUuid = (string) ($data['device_uuid'] ?? Str::uuid());
        $deviceName = (string) ($data['device_name'] ?? 'Web Browser');
        $platform = DevicePlatform::tryFrom((string) ($data['platform'] ?? 'web')) ?? DevicePlatform::WEB;

        $existingDevice = UserDevice::query()
            ->where('user_id', $user->id)
            ->where('device_uuid', $deviceUuid)
            ->first();

        if ($existingDevice !== null && $existingDevice->personal_access_token_id !== null) {
            $user->tokens()->where('id', $existingDevice->personal_access_token_id)->delete();
        }

        $newToken = $user->createToken($deviceName.':'.$platform->value);

        $device = UserDevice::query()->updateOrCreate(
            [
                'user_id' => $user->id,
                'device_uuid' => $deviceUuid,
            ],
            [
                'device_name' => $deviceName,
                'platform' => $platform,
                'app_version' => isset($data['app_version']) ? (string) $data['app_version'] : null,
                'push_token' => isset($data['push_token']) ? (string) $data['push_token'] : null,
                'personal_access_token_id' => $newToken->accessToken->id,
                'last_seen_at' => now()->utc(),
                'revoked_at' => null,
            ],
        );

        return [$newToken->plainTextToken, $device];
    }
}
