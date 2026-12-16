<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Identity\Models\Permission;
use App\Domains\Identity\Models\Role;
use Illuminate\Database\Seeder;

final class RbacCoreSeeder extends Seeder
{
    public function run(): void
    {
        $permissionsCatalog = [
            ['slug' => 'profile.read', 'domain' => 'identity', 'name' => 'Read own profile'],
            ['slug' => 'profile.update', 'domain' => 'identity', 'name' => 'Update own profile'],
            ['slug' => 'sports.read', 'domain' => 'sports', 'name' => 'Read sports and matches'],
            ['slug' => 'odds.read', 'domain' => 'odds', 'name' => 'Read odds snapshots'],
            ['slug' => 'portfolios.manage', 'domain' => 'bankroll', 'name' => 'Manage own virtual portfolios'],
            ['slug' => 'tickets.simulate', 'domain' => 'simulation', 'name' => 'Create and validate virtual tickets'],
            ['slug' => 'strategies.manage', 'domain' => 'strategy', 'name' => 'Create and manage own strategies'],
            ['slug' => 'backtests.run', 'domain' => 'backtesting', 'name' => 'Run historical backtests'],
            ['slug' => 'challenges.participate', 'domain' => 'gamification', 'name' => 'Participate in challenges'],
            ['slug' => 'sync.execute', 'domain' => 'synchronization', 'name' => 'Synchronize mobile offline operations'],
            ['slug' => 'admin.dashboard.view', 'domain' => 'administration', 'name' => 'View admin dashboard'],
            ['slug' => 'admin.users.manage', 'domain' => 'administration', 'name' => 'Manage users'],
            ['slug' => 'admin.roles.view', 'domain' => 'administration', 'name' => 'View roles and permissions'],
            ['slug' => 'admin.plans.manage', 'domain' => 'administration', 'name' => 'Manage plans and quotas'],
            ['slug' => 'admin.subscriptions.manage', 'domain' => 'administration', 'name' => 'Manage user subscriptions'],
            ['slug' => 'admin.sports.manage', 'domain' => 'administration', 'name' => 'Manage sports, competitions, matches'],
            ['slug' => 'admin.providers.manage', 'domain' => 'administration', 'name' => 'Manage data providers and sync jobs'],
            ['slug' => 'admin.tickets.resettle', 'domain' => 'administration', 'name' => 'Audited administrative ticket resettlement'],
            ['slug' => 'admin.audit_logs.view', 'domain' => 'administration', 'name' => 'View audit logs'],
            ['slug' => 'admin.content.manage', 'domain' => 'administration', 'name' => 'Manage platform content'],
            ['slug' => 'admin.roles.manage', 'domain' => 'administration', 'name' => 'Manage roles, permissions and admins'],
            ['slug' => 'admin.settings.manage', 'domain' => 'administration', 'name' => 'Manage global system settings'],
        ];

        $permissionIdsBySlug = [];
        foreach ($permissionsCatalog as $perm) {
            $model = Permission::query()->updateOrCreate(
                ['slug' => $perm['slug']],
                [
                    'domain' => $perm['domain'],
                    'name' => $perm['name'],
                ],
            );
            $permissionIdsBySlug[$perm['slug']] = $model->id;
        }

        $userRole = Role::query()->updateOrCreate(
            ['slug' => 'user'],
            [
                'name' => 'Utilisateur',
                'description' => 'Rôle de base authentifié ; les quotas et fonctionnalités avancées sont gouvernés par le plan d\'abonnement.',
                'is_system' => true,
            ],
        );

        $adminRole = Role::query()->updateOrCreate(
            ['slug' => 'admin'],
            [
                'name' => 'Administrateur',
                'description' => 'Gestion opérationnelle des utilisateurs, abonnements, données sportives et supervision.',
                'is_system' => true,
            ],
        );

        $superAdminRole = Role::query()->updateOrCreate(
            ['slug' => 'super_admin'],
            [
                'name' => 'Super Administrateur',
                'description' => 'Accès complet incluant la gestion des administrateurs et paramètres globaux.',
                'is_system' => true,
            ],
        );

        $userPermissions = [
            'profile.read',
            'profile.update',
            'sports.read',
            'odds.read',
            'portfolios.manage',
            'tickets.simulate',
            'strategies.manage',
            'backtests.run',
            'challenges.participate',
            'sync.execute',
        ];

        $adminPermissions = array_merge($userPermissions, [
            'admin.dashboard.view',
            'admin.users.manage',
            'admin.roles.view',
            'admin.roles.manage',
            'admin.plans.manage',
            'admin.subscriptions.manage',
            'admin.sports.manage',
            'admin.providers.manage',
            'admin.tickets.resettle',
            'admin.audit_logs.view',
            'admin.content.manage',
        ]);

        $userRole->permissions()->sync(
            array_map(fn (string $slug): int => $permissionIdsBySlug[$slug], $userPermissions),
        );

        $adminRole->permissions()->sync(
            array_map(fn (string $slug): int => $permissionIdsBySlug[$slug], $adminPermissions),
        );

        $superAdminRole->permissions()->sync(array_values($permissionIdsBySlug));
    }
}
