<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Models\Role;
use App\Domains\Subscription\Enums\BillingCycle;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Models\Subscription;
use App\Models\User;
use Database\Seeders\DevAdminSeeder;
use Database\Seeders\GamificationAndAdminCoreSeeder;
use Database\Seeders\PlansCoreSeeder;
use Database\Seeders\RbacCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class EngagementAndAdminTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacCoreSeeder::class);
        $this->seed(PlansCoreSeeder::class);
        $this->seed(GamificationAndAdminCoreSeeder::class);
        $this->seed(DevAdminSeeder::class);
    }

    public function test_openapi_specification_endpoint_returns_valid_v31_document(): void
    {
        $this->getJson('/api/v1/docs/openapi.json')
            ->assertOk()
            ->assertJsonPath('openapi', '3.1.0')
            ->assertJsonStructure(['info' => ['title', 'version'], 'paths' => ['/health', '/strategy-comparisons', '/challenges', '/admin/dashboard']]);
    }

    public function test_strategy_comparison_and_backtest_export_enforce_plan_entitlements(): void
    {
        $freeUser = User::factory()->create();
        $freeUser->roles()->attach(Role::query()->where('slug', RoleSlug::USER->value)->firstOrFail()->id);

        // Seed 2 synthetic finished matches with pre-match odds snapshots
        $match1 = DB::table('matches')->insertGetId([
            'uuid' => (string) Str::uuid(),
            'home' => 'PSG',
            'away' => 'OM',
            'kickoff_at' => '2026-01-10 20:00:00',
            'data_origin' => 'synthetic_dev',
            'result_at' => '2026-01-10 22:00:00',
            'home_score' => 2,
            'away_score' => 1,
            'void' => false,
        ]);
        $match2 = DB::table('matches')->insertGetId([
            'uuid' => (string) Str::uuid(),
            'home' => 'Lyon',
            'away' => 'Lille',
            'kickoff_at' => '2026-01-12 20:00:00',
            'data_origin' => 'synthetic_dev',
            'result_at' => '2026-01-12 22:00:00',
            'home_score' => 0,
            'away_score' => 1,
            'void' => false,
        ]);
        DB::table('odds_snapshots')->insert([
            ['uuid' => (string) Str::uuid(), 'match_id' => $match1, 'selection' => '1', 'odds' => '1.8000', 'captured_at' => '2026-01-10 19:00:00'],
            ['uuid' => (string) Str::uuid(), 'match_id' => $match1, 'selection' => 'BTTS', 'odds' => '1.9000', 'captured_at' => '2026-01-10 19:00:00'],
            ['uuid' => (string) Str::uuid(), 'match_id' => $match2, 'selection' => '1', 'odds' => '2.1000', 'captured_at' => '2026-01-12 19:00:00'],
            ['uuid' => (string) Str::uuid(), 'match_id' => $match2, 'selection' => 'BTTS', 'odds' => '2.0000', 'captured_at' => '2026-01-12 19:00:00'],
        ]);

        // Free user denied strategy comparison
        $this->actingAs($freeUser, 'sanctum')
            ->postJson('/api/v1/strategy-comparisons', [
                'strategy_uuids' => [(string) Str::uuid(), (string) Str::uuid()],
                'from' => '2026-01-01',
                'to' => '2026-01-31',
                'initial_capital' => '1000.00',
                'data_origin' => 'synthetic_dev',
            ])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PLAN_UPGRADE_REQUIRED');

        // Upgrade user to Pro
        $proPlan = Plan::query()->where('slug', 'pro')->firstOrFail();
        Subscription::query()->create([
            'user_id' => $freeUser->id,
            'plan_id' => $proPlan->id,
            'status' => SubscriptionStatus::ACTIVE,
            'billing_cycle' => BillingCycle::MONTHLY,
            'current_period_start' => now()->utc(),
            'current_period_end' => now()->utc()->addMonth(),
        ]);

        $s1 = $this->actingAs($freeUser, 'sanctum')->postJson('/api/v1/strategies', [
            'name' => 'Home Favorites',
            'selection' => '1',
            'min_odds' => '1.5000',
            'max_odds' => '2.5000',
            'stake' => '100.00',
        ])->assertCreated()->json('data.uuid');

        $s2 = $this->actingAs($freeUser, 'sanctum')->postJson('/api/v1/strategies', [
            'name' => 'BTTS Yes',
            'selection' => 'BTTS',
            'min_odds' => '1.5000',
            'max_odds' => '2.5000',
            'stake' => '100.00',
        ])->assertCreated()->json('data.uuid');

        $this->actingAs($freeUser, 'sanctum')
            ->postJson('/api/v1/strategy-comparisons', [
                'name' => 'Home vs BTTS Janvier',
                'strategy_uuids' => [$s1, $s2],
                'from' => '2026-01-01',
                'to' => '2026-01-31',
                'initial_capital' => '1000.00',
                'data_origin' => 'synthetic_dev',
            ])
            ->assertCreated()
            ->assertJsonCount(2, 'data.result.strategies')
            ->assertJsonPath('data.result.strategies.0.decided_bets', 2)
            ->assertJsonPath('data.result.strategies.0.net_profit', '-20.00')
            ->assertJsonPath('data.result.strategies.1.net_profit', '-10.00');

        // Run a backtest and verify CSV export
        $btUuid = (string) $this->actingAs($freeUser, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/v1/backtests', [
                'strategy_id' => $s1,
                'from' => '2026-01-01',
                'to' => '2026-01-31',
                'initial_capital' => '1000.00',
                'walk_forward' => false,
                'data_origin' => 'synthetic_dev',
            ])
            ->assertStatus(202)
            ->json('data.uuid');

        $csvResponse = $this->actingAs($freeUser, 'sanctum')
            ->get('/api/v1/backtests/'.$btUuid.'/export?format=csv');
        $csvResponse->assertOk();
        $this->assertStringContainsString('ZERO REAL MONEY', (string) $csvResponse->getContent());
        $this->assertStringContainsString('1.8000', (string) $csvResponse->getContent());
    }

    public function test_challenges_gamification_and_notifications_lifecycle(): void
    {
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', RoleSlug::USER->value)->firstOrFail()->id);

        $challenges = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/challenges')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->json('data');

        $challengeUuid = (string) $challenges[0]['uuid'];

        // Join challenge -> creates standardized portfolio, awards badge, sends in-app notification
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/challenges/'.$challengeUuid.'/join')
            ->assertCreated()
            ->assertJsonPath('data.already_joined', false);

        // Leaderboard includes user
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/challenges/'.$challengeUuid.'/leaderboard')
            ->assertOk()
            ->assertJsonCount(1, 'data.entries')
            ->assertJsonPath('data.entries.0.qualified', false);

        // Complete learning objective -> XP increases and badge unlocks
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/gamification/objectives/manage_drawdown/complete')
            ->assertOk()
            ->assertJsonPath('data.completed', true);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/gamification/profile')
            ->assertOk()
            ->assertJsonPath('data.xp', 245) // 75 (challenge badge) + 70 (objective) + 100 (bankroll_discipline badge)
            ->assertJsonPath('data.level', 3);

        // Notification created on join and can be marked read
        $notifResp = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('data.unread_count', 1);

        $notifId = (string) $notifResp->json('data.items.0.id');
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/'.$notifId.'/read')
            ->assertOk();

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('data.unread_count', 0);

        // Dashboard analytics overview works cleanly on provisioned portfolio
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/analytics/overview')
            ->assertOk()
            ->assertJsonPath('data.portfolio.initial_capital', '1000.00');
    }

    public function test_admin_dashboard_plan_updates_audited_resettlement_and_rbac_guard(): void
    {
        $regularUser = User::factory()->create();
        $regularUser->roles()->attach(Role::query()->where('slug', RoleSlug::USER->value)->firstOrFail()->id);

        // Regular user blocked from admin dashboard
        $this->actingAs($regularUser, 'sanctum')
            ->getJson('/api/v1/admin/dashboard')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'FORBIDDEN_PERMISSION');

        $superAdmin = User::query()->where('email', 'admin@betlab.local')->firstOrFail();

        // Dashboard KPIs
        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonStructure(['data' => ['users_registered', 'paid_subscribers', 'mrr_eur', 'arr_eur', 'conversion_rate_pct', 'churn_rate_pct']]);

        // Dynamically update Starter plan quota in DB
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/admin/plans/starter', [
                'price_monthly' => '5.49',
                'features' => ['max_portfolios' => 5],
            ])
            ->assertOk()
            ->assertJsonPath('data.price_monthly', '5.49')
            ->assertJsonPath('data.features.max_portfolios', 5);

        // Audited ticket resettlement
        $portfolioId = DB::table('portfolios')->insertGetId([
            'uuid' => (string) Str::uuid(),
            'user_id' => $regularUser->id,
            'name' => 'Audit Wallet',
            'currency' => 'EUR',
            'initial_capital' => '500.00',
            'available_balance' => '400.00',
        ]);
        $ticketUuid = (string) Str::uuid();
        $ticketId = DB::table('tickets')->insertGetId([
            'uuid' => $ticketUuid,
            'user_id' => $regularUser->id,
            'portfolio_id' => $portfolioId,
            'status' => 'lost',
            'stake' => '100.00',
            'total_odds' => '2.0000',
            'selections' => '[]',
            'created_at' => now()->utc(),
            'updated_at' => now()->utc(),
        ]);
        DB::table('ticket_settlements')->insert([
            'ticket_id' => $ticketId,
            'version' => 1,
            'status' => 'lost',
            'payout' => '0.00',
            'created_at' => now()->utc(),
        ]);

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/admin/tickets/'.$ticketUuid.'/resettle', [
                'status' => 'won',
                'payout' => '200.00',
                'reason' => 'Correction officielle du score confirmée par la ligue.',
            ])
            ->assertOk()
            ->assertJsonPath('data.version', 2)
            ->assertJsonPath('data.ledger_delta', '200.00');

        $this->assertSame('600.00', (string) DB::table('portfolios')->where('id', $portfolioId)->value('available_balance'));

        // Audit logs recorded both plan update & ticket resettlement
        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/admin/audit-logs')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Global settings update
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => ['backtesting.min_sample_warning' => '40'],
            ])
            ->assertOk();
    }
}
