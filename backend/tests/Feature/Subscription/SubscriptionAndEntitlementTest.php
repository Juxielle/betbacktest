<?php

declare(strict_types=1);

namespace Tests\Feature\Subscription;

use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Models\Role;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Models\Subscription;
use App\Domains\Subscription\Services\EntitlementService;
use App\Models\User;
use Database\Seeders\PlansCoreSeeder;
use Database\Seeders\RbacCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

final class SubscriptionAndEntitlementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacCoreSeeder::class);
        $this->seed(PlansCoreSeeder::class);
    }

    public function test_public_plans_endpoint_exposes_all_configurable_plans(): void
    {
        $this->getJson('/api/v1/plans')
            ->assertOk()
            ->assertJsonCount(4, 'data')
            ->assertJsonPath('data.0.slug', 'free')
            ->assertJsonPath('data.1.slug', 'starter')
            ->assertJsonPath('data.1.price_monthly', '4.99')
            ->assertJsonPath('data.2.slug', 'pro')
            ->assertJsonPath('data.2.price_monthly', '9.99')
            ->assertJsonPath('data.3.slug', 'premium')
            ->assertJsonPath('data.3.price_monthly', '19.99');
    }

    /**
     * Critical Business Test #9:
     * A Free user cannot use a Pro feature — enforced exclusively server-side.
     */
    public function test_free_user_cannot_access_pro_feature_and_pro_upgrade_unlocks_it(): void
    {
        $user = User::factory()->create();
        $userRole = Role::query()->where('slug', RoleSlug::USER->value)->firstOrFail();
        $user->roles()->attach($userRole->id);

        // 1. Free user receives 403 PLAN_UPGRADE_REQUIRED
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/entitlements/backtesting-access')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PLAN_UPGRADE_REQUIRED')
            ->assertJsonPath('error.details.required_feature', 'backtesting_enabled')
            ->assertJsonPath('error.details.current_plan', 'free');

        // 2. Validate WELCOME20 coupon on Pro Monthly (9.99 * 20% = 2.00 -> 7.99)
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/coupons/validate', [
                'code' => 'WELCOME20',
                'plan_slug' => 'pro',
                'billing_cycle' => 'monthly',
            ])
            ->assertOk()
            ->assertJsonPath('data.subtotal', '9.99')
            ->assertJsonPath('data.discount', '2.00')
            ->assertJsonPath('data.total', '7.99');

        // 3. Subscribe to Pro with Idempotency-Key
        $idempotencyKey = (string) Str::uuid();
        $subResp = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', $idempotencyKey)
            ->postJson('/api/v1/subscriptions', [
                'plan_slug' => 'pro',
                'billing_cycle' => 'monthly',
                'payment_provider' => 'sandbox',
                'coupon_code' => 'WELCOME20',
            ])
            ->assertCreated()
            ->assertJsonPath('data.subscription.plan.slug', 'pro')
            ->assertJsonPath('data.invoice.total', '7.99');

        $invoiceNumber = (string) $subResp->json('data.invoice.invoice_number');

        // 4. Replaying the same Idempotency-Key does not double charge or create a second invoice
        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', $idempotencyKey)
            ->postJson('/api/v1/subscriptions', [
                'plan_slug' => 'pro',
                'billing_cycle' => 'monthly',
                'payment_provider' => 'sandbox',
                'coupon_code' => 'WELCOME20',
            ])
            ->assertCreated()
            ->assertJsonPath('data.invoice.invoice_number', $invoiceNumber);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/invoices')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // 5. Pro user now passes server-side feature gate & has Pro quotas from DB
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/entitlements/backtesting-access')
            ->assertOk()
            ->assertJsonPath('data.allowed', true);

        $entitlements = app(EntitlementService::class);
        $this->assertSame(10, $entitlements->getQuota($user, 'max_portfolios'));
        $this->assertSame(50, $entitlements->getQuota($user, 'max_monthly_backtests'));

        // 6. Cancel subscription -> immediately reverts to Free entitlements
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/subscriptions/cancel')
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/entitlements/backtesting-access')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PLAN_UPGRADE_REQUIRED');
    }

    public function test_signed_webhook_transitions_subscription_to_past_due_and_rejects_bad_signature(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/v1/subscriptions', [
                'plan_slug' => 'starter',
                'billing_cycle' => 'monthly',
                'payment_provider' => 'sandbox',
            ])
            ->assertCreated();

        $subscription = Subscription::query()->where('user_id', $user->id)->firstOrFail();

        // Invalid signature -> 401
        $this->withHeader('X-Betlab-Signature', 'tampered-hmac')
            ->postJson('/api/v1/webhooks/payments/sandbox', [
                'event_id' => 'evt_bad_sig_1',
                'event_type' => 'invoice.payment_failed',
                'external_subscription_id' => $subscription->external_subscription_id,
            ])
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'WEBHOOK_INVALID_SIGNATURE');

        // Valid HMAC-SHA256 signature -> transitions to past_due
        $payload = [
            'event_id' => 'evt_valid_fail_1',
            'event_type' => 'invoice.payment_failed',
            'external_subscription_id' => $subscription->external_subscription_id,
        ];
        $raw = json_encode($payload, JSON_THROW_ON_ERROR);
        $secret = (string) env('SANDBOX_WEBHOOK_SECRET', 'betlab_sandbox_webhook_secret');
        $signature = hash_hmac('sha256', $raw, $secret);

        $this->call(
            'POST',
            '/api/v1/webhooks/payments/sandbox',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_BETLAB_SIGNATURE' => $signature,
            ],
            $raw,
        )->assertOk()
            ->assertJsonPath('data.status', 'processed');

        $this->assertSame(SubscriptionStatus::PAST_DUE, $subscription->fresh()?->status);
    }
}
