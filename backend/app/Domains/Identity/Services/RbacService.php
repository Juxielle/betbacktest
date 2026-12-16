<?php

declare(strict_types=1);

namespace App\Domains\Identity\Services;

use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Models\Role;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;

final class RbacService
{
    /**
     * @throws AuthorizationException
     */
    public function assignRole(User $actor, User $target, RoleSlug $roleSlug): User
    {
        if (in_array($roleSlug, [RoleSlug::ADMIN, RoleSlug::SUPER_ADMIN], true) && ! $actor->isSuperAdmin()) {
            throw new AuthorizationException('Only a super_admin can assign admin or super_admin roles.');
        }

        $role = Role::query()->where('slug', $roleSlug->value)->firstOrFail();

        $target->roles()->syncWithoutDetaching([
            $role->id => [
                'assigned_by' => $actor->id,
                'assigned_at' => now('UTC'),
            ],
        ]);

        return $target->fresh(['roles']) ?? $target;
    }

    /**
     * @throws AuthorizationException
     */
    public function revokeRole(User $actor, User $target, RoleSlug $roleSlug): User
    {
        if (in_array($roleSlug, [RoleSlug::ADMIN, RoleSlug::SUPER_ADMIN], true) && ! $actor->isSuperAdmin()) {
            throw new AuthorizationException('Only a super_admin can revoke admin or super_admin roles.');
        }

        if ($actor->id === $target->id && $roleSlug === RoleSlug::SUPER_ADMIN) {
            throw new AuthorizationException('A super_admin cannot revoke their own super_admin role.');
        }

        $role = Role::query()->where('slug', $roleSlug->value)->firstOrFail();
        $target->roles()->detach($role->id);

        return $target->fresh(['roles']) ?? $target;
    }
}
