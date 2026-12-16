<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Identity\Enums\UserStatus;
use App\Domains\Identity\Models\Role;
use App\Domains\Identity\Models\UserPreference;
use App\Domains\Identity\Models\UserProfile;
use App\Domains\Subscription\Enums\BillingCycle;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Models\Subscription;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

class DevAdminSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('DevAdminSeeder cannot run in production.');
        }

        $superAdminRole = Role::query()->where('slug', 'super_admin')->firstOrFail();
        $premiumPlan = Plan::query()->where('slug', 'premium')->firstOrFail();

        $admin = User::query()->updateOrCreate(
            ['email' => 'admin@betlab.local'],
            [
                'name' => 'BETLAB Super Admin',
                'password' => 'BetlabAdmin!2026',
                'status' => UserStatus::ACTIVE,
                'email_verified_at' => now()->utc(),
            ],
        );

        UserProfile::query()->firstOrCreate(
            ['user_id' => $admin->id],
            [
                'first_name' => 'Super',
                'last_name' => 'Admin',
                'display_name' => 'BETLAB Admin',
                'country_code' => 'GA',
                'experience_level' => 'advanced',
                'accepted_terms_at' => now()->utc(),
                'accepted_virtual_disclaimer_at' => now()->utc(),
            ],
        );

        UserPreference::query()->firstOrCreate(
            ['user_id' => $admin->id],
            [
                'locale' => 'fr',
                'timezone' => 'UTC',
                'display_currency' => 'EUR',
            ],
        );

        $admin->roles()->syncWithoutDetaching([$superAdminRole->id]);

        Subscription::query()->firstOrCreate(
            ['user_id' => $admin->id, 'plan_id' => $premiumPlan->id],
            [
                'status' => SubscriptionStatus::ACTIVE,
                'billing_cycle' => BillingCycle::YEARLY,
                'current_period_start' => now()->utc(),
                'current_period_end' => now()->utc()->addYear(),
            ],
        );
    }
}
