<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1;

use App\Domains\Identity\Models\Role;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Models\Subscription;
use App\Models\User;
use Database\Seeders\PlansCoreSeeder;
use Database\Seeders\RbacCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

final class SubscriptionEntitlementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacCoreSeeder::class);
        $this->seed(PlansCoreSeeder::class);
    }

    public function test_public_plans_catalog_exposes_configurable_tiers_and_features(): void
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
     * Critical Business Test #9: A Free user cannot use a Pro feature (enforced server-side).
     */
    public function test_free_user_cannot_access_pro_backtesting_feature_and_upgrade_unlocks_it(): void
    {
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', 'user')->firstOrFail()->id);

        // 1. Free user blocked server-side with 403 PLAN_UPGRADE_REQUIRED
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/entitlements/backtesting-access')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PLAN_UPGRADE_REQUIRED')
            ->assertJsonPath('error.details.required_feature', 'backtesting_enabled')
            ->assertJsonPath('error.details.current_plan', 'free');

        // 2. Validate WELCOME20 coupon on Pro Monthly (9.99 -> 20% = 2.00 discount -> 7.99 total)
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/coupons/validate', [
                'plan_slug' => 'pro',
                'billing_cycle' => 'monthly',
                'code' => 'WELCOME20',
            ])
            ->assertOk()
            ->assertJsonPath('data.subtotal', '9.99')
            ->assertJsonPath('data.discount', '2.00')
            ->assertJsonPath('data.total', '7.99');

        // 3. Subscribe to Pro with Idempotency-Key
        $idempotencyKey = (string) Str::uuid();
        $subResponse = $this->actingAs($user, 'sanctum')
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

        $invoiceNumber = (string) $subResponse->json('data.invoice.invoice_number');

        // 4. Replaying the same Idempotency-Key returns the exact same invoice (zero duplicate charge)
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

        // 5. Pro user now passes server-side feature gate
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/entitlements/backtesting-access')
            ->assertOk()
            ->assertJsonPath('data.allowed', true);

        // 6. Cancel subscription -> immediately falls back to Free entitlements
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/subscriptions/cancel')
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/entitlements/backtesting-access')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PLAN_UPGRADE_REQUIRED');
    }

    public function test_signed_payment_webhook_updates_subscription_and_rejects_invalid_signature(): void
    {
        $user = User::factory()->create();
        $idempotencyKey = (string) Str::uuid();

        $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', $idempotencyKey)
            ->postJson('/api/v1/subscriptions', [
                'plan_slug' => 'starter',
                'billing_cycle' => 'monthly',
                'payment_provider' => 'sandbox',
            ])
            ->assertCreated();

        $subscription = Subscription::query()->where('user_id', $user->id)->firstOrFail();

        $payload = [
            'event_id' => 'evt_fail_001',
            'event_type' => 'invoice.payment_failed',
            'external_subscription_id' => $subscription->external_subscription_id,
        ];
        $raw = json_encode($payload, JSON_THROW_ON_ERROR);

        // Invalid signature rejected
        $this->withHeader('X-Betlab-Signature', 'invalid_hmac')
            ->postJson('/api/v1/webhooks/payments/sandbox', $payload)
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'WEBHOOK_INVALID_SIGNATURE');

        // Valid HMAC signature transitions subscription to past_due
        $secret = (string) env('SANDBOX_WEBHOOK_SECRET', 'betlab_sandbox_webhook_secret');
        $validPayload = [
            'event_id' => 'evt_fail_002',
            'event_type' => 'invoice.payment_failed',
            'external_subscription_id' => $subscription->external_subscription_id,
        ];
        $validRaw = json_encode($validPayload, JSON_THROW_ON_ERROR);
        $validSig = hash_hmac('sha256', $validRaw, $secret);

        $this->call(
            'POST',
            '/api/v1/webhooks/payments/sandbox',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_BETLAB_SIGNATURE' => $validSig,
            ],
            $validRaw,
        )->assertOk()
            ->assertJsonPath('data.status', 'processed');

        $this->assertSame(SubscriptionStatus::PAST_DUE, $subscription->fresh()->status);
    }
}
