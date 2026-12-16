<?php

declare(strict_types=1);

namespace Tests\Feature\Identity;

use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Models\Role;
use App\Models\User;
use Database\Seeders\RbacCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class RbacTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacCoreSeeder::class);
    }

    public function test_standard_user_is_denied_admin_roles_endpoint(): void
    {
        $user = User::factory()->create();
        $userRole = Role::query()->where('slug', RoleSlug::USER->value)->firstOrFail();
        $user->roles()->attach($userRole->id);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/admin/roles')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'FORBIDDEN_PERMISSION');
    }

    public function test_admin_can_list_roles_but_cannot_escalate_to_admin_or_super_admin(): void
    {
        $admin = User::factory()->create();
        $adminRole = Role::query()->where('slug', RoleSlug::ADMIN->value)->firstOrFail();
        $admin->roles()->attach($adminRole->id);

        $target = User::factory()->create();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/roles')
            ->assertOk();

        // Admin cannot grant admin role (only super_admin can)
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/users/{$target->uuid}/roles", ['role' => 'admin'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'FORBIDDEN_PRIVILEGE_ESCALATION');
    }

    public function test_super_admin_can_assign_and_revoke_admin_role(): void
    {
        $superAdmin = User::factory()->create();
        $superAdminRole = Role::query()->where('slug', RoleSlug::SUPER_ADMIN->value)->firstOrFail();
        $superAdmin->roles()->attach($superAdminRole->id);

        $target = User::factory()->create();

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson("/api/v1/admin/users/{$target->uuid}/roles", ['role' => 'admin'])
            ->assertOk()
            ->assertJsonPath('data.roles', ['admin']);

        $this->assertTrue($target->fresh()?->hasRole(RoleSlug::ADMIN));

        $this->actingAs($superAdmin, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$target->uuid}/roles", ['role' => 'admin'])
            ->assertOk()
            ->assertJsonPath('data.roles', []);

        $this->assertFalse($target->fresh()?->hasRole(RoleSlug::ADMIN));
    }
}
