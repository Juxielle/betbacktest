<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Domains\Identity\Enums\RoleSlug;
use App\Models\User;
use Database\Seeders\PlansCoreSeeder;
use Database\Seeders\RbacCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class AuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacCoreSeeder::class);
        $this->seed(PlansCoreSeeder::class);
    }

    public function test_user_can_register_with_profile_preferences_device_and_default_user_role(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Jean Analyste',
            'email' => 'jean@betlab.test',
            'password' => 'SecurePass123',
            'password_confirmation' => 'SecurePass123',
            'accept_virtual_terms' => true,
            'locale' => 'fr',
            'timezone' => 'Africa/Libreville',
            'display_currency' => 'XAF',
            'device_uuid' => 'mobile-dev-001',
            'device_name' => 'Pixel 9',
            'platform' => 'android',
            'app_version' => '1.0.0',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.user.email', 'jean@betlab.test')
            ->assertJsonPath('data.user.locale', 'fr')
            ->assertJsonPath('data.user.timezone', 'Africa/Libreville')
            ->assertJsonPath('data.user.preferences.display_currency', 'XAF')
            ->assertJsonPath('data.user.roles', [RoleSlug::USER->value])
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.device.device_uuid', 'mobile-dev-001');

        $this->assertDatabaseHas('users', ['email' => 'jean@betlab.test']);
        $this->assertDatabaseHas('user_profiles', ['display_name' => 'Jean Analyste']);
        $this->assertDatabaseHas('user_preferences', ['display_currency' => 'XAF']);
        $this->assertDatabaseHas('user_devices', ['device_uuid' => 'mobile-dev-001', 'platform' => 'android']);
    }

    public function test_registration_requires_accepting_virtual_only_terms(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'No Terms',
            'email' => 'noterms@betlab.test',
            'password' => 'SecurePass123',
            'password_confirmation' => 'SecurePass123',
            'accept_virtual_terms' => false,
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['accept_virtual_terms']);
    }

    public function test_user_can_login_fetch_me_update_password_and_logout(): void
    {
        $user = User::factory()->create([
            'email' => 'trader@betlab.test',
            'password' => 'InitialPass123',
        ]);

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'trader@betlab.test',
            'password' => 'InitialPass123',
            'device_uuid' => 'web-browser-1',
            'platform' => 'web',
        ]);

        $login->assertOk();
        $token = (string) $login->json('data.token');
        $this->assertNotEmpty($token);

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.uuid', $user->uuid);

        $this->withToken($token)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'InitialPass123',
                'password' => 'NewSecurePass456',
                'password_confirmation' => 'NewSecurePass456',
            ])
            ->assertOk()
            ->assertJsonPath('data.password_updated', true);

        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk()
            ->assertJsonPath('data.logged_out', true);

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_suspended_user_cannot_login(): void
    {
        User::factory()->suspended()->create([
            'email' => 'suspended@betlab.test',
            'password' => 'SecurePass123',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'suspended@betlab.test',
            'password' => 'SecurePass123',
        ])->assertForbidden()
            ->assertJsonPath('error.code', 'AUTH_ACCOUNT_RESTRICTED');
    }

    public function test_logout_all_revokes_all_tokens_and_devices(): void
    {
        User::factory()->create([
            'email' => 'multi@betlab.test',
            'password' => 'SecurePass123',
        ]);

        $t1 = (string) $this->postJson('/api/v1/auth/login', [
            'email' => 'multi@betlab.test',
            'password' => 'SecurePass123',
            'device_uuid' => 'dev-1',
            'platform' => 'web',
        ])->json('data.token');

        $this->postJson('/api/v1/auth/login', [
            'email' => 'multi@betlab.test',
            'password' => 'SecurePass123',
            'device_uuid' => 'dev-2',
            'platform' => 'ios',
        ])->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 2);

        $this->withToken($t1)
            ->postJson('/api/v1/auth/logout-all')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }
}
