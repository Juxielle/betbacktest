<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            RbacCoreSeeder::class,
            PlansCoreSeeder::class,
            GamificationAndAdminCoreSeeder::class,
        ]);

        if (! app()->isProduction()) {
            $this->call([
                DevAdminSeeder::class,
            ]);
        }

        if (app()->environment('local', 'testing')) {
            $this->call(DevTestAccountsSeeder::class);
        }
    }
}
