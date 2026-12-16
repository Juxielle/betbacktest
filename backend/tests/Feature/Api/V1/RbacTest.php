<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1;

use App\Domains\Identity\Models\Role;
use App\Models\User;
use Database\Seeders\DevAdminSeeder;
use Database\Seeders\PlansCoreSeeder;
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
        $this->seed(PlansCoreSeeder::class);
        $this->seed(DevAdminSeeder::class);
    }

    public function test_standard_user_is_denied_admin_role_endpoints(): void
    {
        $user = User::factory()->create();
        $userRole = Role::query()->where('slug', 'user')->firstOrFail();
        $user->roles()->attach($userRole->id);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/admin/roles')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'FORBIDDEN_PERMISSION');
    }

    public function test_admin_without_roles_permission_cannot_manage_roles(): void
    {
        $admin = User::factory()->create();
        $adminRole = Role::query()->where('slug', 'admin')->firstOrFail();
        $admin->roles()->attach($adminRole->id);
        $adminRole->permissions()->detach();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/roles')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'FORBIDDEN_PERMISSION');
    }

    public function test_super_admin_can_list_and_assign_roles(): void
    {
        $superAdmin = User::query()->where('email', 'admin@betlab.local')->firstOrFail();
        $target = User::factory()->create();

        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/admin/roles')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/admin/users/'.$target->uuid.'/roles', [
                'role' => 'admin',
            ])
            ->assertOk();

        $this->assertTrue($target->fresh()->hasRole('admin'));
    }
}
