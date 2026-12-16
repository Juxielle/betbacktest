<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Models\Role;
use App\Domains\Identity\Services\AuthService;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final class DevTestAccountsSeeder extends Seeder
{
    public function run(AuthService $auth): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('DevTestAccountsSeeder requires a local or testing environment.');
        }

        DB::transaction(function () use ($auth): void {
            foreach ([
                ['Admin', 'admin@gmail.com', 'admin', RoleSlug::ADMIN],
                ['Client', 'client@gmail.com', 'client', RoleSlug::USER],
            ] as [$name, $email, $password, $role]) {
                if (User::withTrashed()->where('email', $email)->exists()) {
                    continue;
                }

                $user = $auth->register([
                    'name' => $name,
                    'email' => $email,
                    'password' => $password,
                    'browser_session' => true,
                ])['user'];

                $roleId = Role::query()->where('slug', $role->value)->firstOrFail()->id;
                $user->roles()->sync([$roleId => ['assigned_at' => now()->utc()]]);
                $user->markEmailAsVerified();
            }
        });
    }
}
