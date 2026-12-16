<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1;

use App\Domains\Identity\Enums\UserStatus;
use App\Models\User;
use Database\Seeders\PlansCoreSeeder;
use Database\Seeders\RbacCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class IdentityAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacCoreSeeder::class);
        $this->seed(PlansCoreSeeder::class);
    }

    public function test_user_can_register_with_virtual_terms_and_receives_default_role_and_free_plan(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Jean Analyste',
            'email' => 'jean@example.com',
            'password' => 'Secret1234',
            'password_confirmation' => 'Secret1234',
            'accept_virtual_terms' => true,
            'locale' => 'fr',
            'display_currency' => 'XAF',
            'device_uuid' => 'dev-mobile-001',
            'device_name' => 'Pixel 9',
            'platform' => 'android',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.user.email', 'jean@example.com')
            ->assertJsonPath('data.user.preferences.display_currency', 'XAF')
            ->assertJsonPath('data.user.roles.0', 'user')
            ->assertJsonPath('data.token_type', 'Bearer');

        $token = (string) $response->json('data.token');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email', 'jean@example.com');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/subscription')
            ->assertOk()
            ->assertJsonPath('data.effective_plan.slug', 'free');
    }

    public function test_registration_requires_virtual_terms_acceptance(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'No Terms',
            'email' => 'noterms@example.com',
            'password' => 'Secret1234',
            'password_confirmation' => 'Secret1234',
            'accept_virtual_terms' => false,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['accept_virtual_terms']);
    }

    public function test_suspended_user_cannot_login(): void
    {
        User::query()->create([
            'name' => 'Suspended User',
            'email' => 'suspended@example.com',
            'password' => 'Secret1234',
            'status' => UserStatus::SUSPENDED,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'suspended@example.com',
            'password' => 'Secret1234',
        ])->assertForbidden()
            ->assertJsonPath('error.code', 'AUTH_ACCOUNT_RESTRICTED');
    }

    public function test_user_can_update_profile_preferences_and_revoke_device(): void
    {
        $register = $this->postJson('/api/v1/auth/register', [
            'name' => 'Alice Quant',
            'email' => 'alice@example.com',
            'password' => 'Secret1234',
            'password_confirmation' => 'Secret1234',
            'accept_virtual_terms' => true,
            'device_uuid' => 'web-device-1',
            'device_name' => 'Chrome Desktop',
            'platform' => 'web',
        ])->assertCreated();

        $token = (string) $register->json('data.token');
        $deviceUuid = (string) $register->json('data.device.uuid');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->putJson('/api/v1/profile', [
                'first_name' => 'Alice',
                'last_name' => 'Quant',
                'country_code' => 'GA',
            ])
            ->assertOk()
            ->assertJsonPath('data.profile.country_code', 'GA');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->putJson('/api/v1/preferences', [
                'locale' => 'en',
                'display_currency' => 'USD',
            ])
            ->assertOk()
            ->assertJsonPath('data.preferences.display_currency', 'USD');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/devices')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->deleteJson('/api/v1/devices/'.$deviceUuid)
            ->assertOk()
            ->assertJsonPath('data.revoked', true);
    }
}
