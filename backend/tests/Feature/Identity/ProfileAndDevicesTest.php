<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Domains\Identity\Models\UserDevice;
use App\Models\User;
use Database\Seeders\RbacCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class ProfileAndDevicesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacCoreSeeder::class);
    }

    public function test_user_can_update_profile_and_preferences_with_supported_currencies(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/profile', [
                'first_name' => 'Amina',
                'last_name' => 'Kouassi',
                'country_code' => 'GA',
                'locale' => 'en',
                'experience_level' => 'intermediate',
            ])
            ->assertOk()
            ->assertJsonPath('data.locale', 'en')
            ->assertJsonPath('data.profile.first_name', 'Amina')
            ->assertJsonPath('data.profile.country_code', 'GA');

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/preferences', [
                'display_currency' => 'USD',
                'odds_format' => 'decimal',
                'default_staking_method' => 'fractional_kelly',
            ])
            ->assertOk()
            ->assertJsonPath('data.preferences.display_currency', 'USD')
            ->assertJsonPath('data.preferences.default_staking_method', 'fractional_kelly');

        // Unsupported currency must be rejected
        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/preferences', [
                'display_currency' => 'BTC',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['display_currency']);
    }

    public function test_user_cannot_revoke_another_users_device_idor_protection(): void
    {
        $owner = User::factory()->create();
        $attacker = User::factory()->create();

        $ownerDevice = UserDevice::query()->create([
            'user_id' => $owner->id,
            'device_uuid' => 'owner-phone-1',
            'device_name' => 'iPhone 16',
            'platform' => 'ios',
            'last_seen_at' => now('UTC'),
        ]);

        // Attacker receives 404 (strict tenant isolation)
        $this->actingAs($attacker, 'sanctum')
            ->deleteJson("/api/v1/devices/{$ownerDevice->uuid}")
            ->assertNotFound()
            ->assertJsonPath('error.code', 'DEVICE_NOT_FOUND');

        $this->assertNull($ownerDevice->fresh()?->revoked_at);

        // Owner can revoke their own device
        $this->actingAs($owner, 'sanctum')
            ->deleteJson("/api/v1/devices/{$ownerDevice->uuid}")
            ->assertOk()
            ->assertJsonPath('data.revoked', true);

        $this->assertNotNull($ownerDevice->fresh()?->revoked_at);
    }
}
