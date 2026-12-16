<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Services;

use App\Domains\Subscription\Contracts\PaymentGatewayInterface;
use App\Domains\Subscription\Enums\BillingCycle;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Exceptions\EntitlementException;
use App\Domains\Subscription\Gateways\SandboxPaymentGateway;
use App\Domains\Subscription\Models\Coupon;
use App\Domains\Subscription\Models\Invoice;
use App\Domains\Subscription\Models\PaymentProvider;
use App\Domains\Subscription\Models\PaymentWebhook;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Models\Subscription;
use App\Domains\Subscription\Models\SubscriptionTransaction;
use App\Models\User;
use App\Shared\Support\DecimalMath;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class SubscriptionService
{
    public function __construct(
        private readonly SandboxPaymentGateway $sandboxGateway,
    ) {}

    /**
     * @return array{subtotal: string, discount: string, total: string, currency: string, coupon: ?Coupon}
     */
    public function calculatePrice(Plan $plan, BillingCycle $cycle, ?string $couponCode = null): array
    {
        $subtotal = match ($cycle) {
            BillingCycle::YEARLY => DecimalMath::normalize((string) $plan->price_yearly),
            BillingCycle::MONTHLY => DecimalMath::normalize((string) $plan->price_monthly),
            BillingCycle::FREE => '0.00',
        };

        $discount = '0.00';
        $coupon = null;

        if ($couponCode !== null && trim($couponCode) !== '') {
            $coupon = Coupon::query()->where('code', strtoupper(trim($couponCode)))->first();
            if ($coupon === null || ! $coupon->isCurrentlyValid()) {
                throw new EntitlementException('COUPON_INVALID', 'Coupon code is invalid or expired.', 422);
            }

            if ($coupon->discount_type === 'percentage') {
                $ratio = DecimalMath::div((string) $coupon->discount_value, '100', 4);
                $discount = DecimalMath::mul($subtotal, $ratio, 2);
            } else {
                $discount = DecimalMath::normalize((string) $coupon->discount_value);
            }

            if (DecimalMath::comp($discount, $subtotal, 2) > 0) {
                $discount = $subtotal;
            }
        }

        $total = DecimalMath::sub($subtotal, $discount, 2);

        return [
            'subtotal' => $subtotal,
            'discount' => $discount,
            'total' => $total,
            'currency' => (string) $plan->currency,
            'coupon' => $coupon,
        ];
    }

    /**
     * @return array{subscription: Subscription, invoice: Invoice}
     */
    public function subscribe(
        User $user,
        Plan $plan,
        BillingCycle $cycle,
        string $providerCode,
        string $idempotencyKey,
        ?string $couponCode = null,
    ): array {
        $existingTx = SubscriptionTransaction::query()
            ->where('idempotency_key', $idempotencyKey)
            ->first();

        if ($existingTx !== null) {
            $existingSub = Subscription::query()->with('plan.features')->findOrFail($existingTx->subscription_id);
            $existingInvoice = Invoice::query()->where('transaction_id', $existingTx->id)->firstOrFail();

            return ['subscription' => $existingSub, 'invoice' => $existingInvoice];
        }

        $provider = PaymentProvider::query()
            ->where('code', $providerCode)
            ->where('is_active', true)
            ->first();

        if ($provider === null && $plan->slug !== 'free') {
            throw new EntitlementException('PAYMENT_PROVIDER_UNAVAILABLE', 'Selected payment provider is not active.', 422);
        }

        $pricing = $this->calculatePrice($plan, $cycle, $couponCode);
        $gateway = $this->resolveGateway($providerCode);

        return DB::transaction(function () use ($user, $plan, $cycle, $provider, $pricing, $gateway, $idempotencyKey): array {
            $now = now()->utc();

            // Cancel previous active subscriptions cleanly
            Subscription::query()
                ->where('user_id', $user->id)
                ->whereIn('status', [SubscriptionStatus::ACTIVE->value, SubscriptionStatus::TRIALING->value, SubscriptionStatus::PAST_DUE->value])
                ->update([
                    'status' => SubscriptionStatus::CANCELLED->value,
                    'cancelled_at' => $now,
                ]);

            $periodEnd = match ($cycle) {
                BillingCycle::YEARLY => $now->copy()->addYear(),
                BillingCycle::MONTHLY => $now->copy()->addMonth(),
                BillingCycle::FREE => null,
            };

            $charge = [
                'external_subscription_id' => null,
                'external_reference' => null,
                'status' => 'succeeded',
            ];

            if (DecimalMath::comp($pricing['total'], '0.00', 2) > 0) {
                $charge = $gateway->createSubscriptionCharge(
                    user: $user,
                    plan: $plan,
                    amount: $pricing['total'],
                    currency: $pricing['currency'],
                    billingCycle: $cycle->value,
                    idempotencyKey: $idempotencyKey,
                );
            }

            $subscription = Subscription::query()->create([
                'user_id' => $user->id,
                'plan_id' => $plan->id,
                'status' => SubscriptionStatus::ACTIVE,
                'billing_cycle' => $cycle,
                'payment_provider_id' => $provider?->id,
                'external_subscription_id' => $charge['external_subscription_id'],
                'current_period_start' => $now,
                'current_period_end' => $periodEnd,
            ]);

            $tx = SubscriptionTransaction::query()->create([
                'subscription_id' => $subscription->id,
                'user_id' => $user->id,
                'payment_provider_id' => $provider?->id,
                'external_reference' => $charge['external_reference'],
                'amount' => $pricing['total'],
                'currency' => $pricing['currency'],
                'status' => $charge['status'],
                'type' => 'initial',
                'idempotency_key' => $idempotencyKey,
                'paid_at' => $now,
            ]);

            if ($pricing['coupon'] !== null) {
                $pricing['coupon']->increment('redeemed_count');
            }

            $invoice = Invoice::query()->create([
                'invoice_number' => 'INV-'.$now->format('Ymd').'-'.strtoupper(Str::random(6)),
                'user_id' => $user->id,
                'subscription_id' => $subscription->id,
                'transaction_id' => $tx->id,
                'subtotal' => $pricing['subtotal'],
                'discount_amount' => $pricing['discount'],
                'tax_amount' => '0.00',
                'total' => $pricing['total'],
                'currency' => $pricing['currency'],
                'status' => 'paid',
                'issued_at' => $now,
                'paid_at' => $now,
            ]);

            return [
                'subscription' => $subscription->load('plan.features'),
                'invoice' => $invoice,
            ];
        });
    }

    public function cancelActiveSubscription(User $user): ?Subscription
    {
        $sub = $user->activeSubscription();
        if ($sub === null) {
            return null;
        }

        $sub->forceFill([
            'status' => SubscriptionStatus::CANCELLED,
            'cancelled_at' => now()->utc(),
        ])->save();

        return $sub->fresh('plan.features');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function handleWebhook(string $providerCode, string $rawPayload, string $signatureHeader, array $payload): PaymentWebhook
    {
        $gateway = $this->resolveGateway($providerCode);
        $validSignature = $gateway->verifyWebhookSignature($rawPayload, $signatureHeader);

        $externalEventId = (string) ($payload['event_id'] ?? Str::uuid());
        $eventType = (string) ($payload['event_type'] ?? 'unknown');

        $existing = PaymentWebhook::query()
            ->where('provider_code', $providerCode)
            ->where('external_event_id', $externalEventId)
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        $webhook = PaymentWebhook::query()->create([
            'provider_code' => $providerCode,
            'external_event_id' => $externalEventId,
            'event_type' => $eventType,
            'signature_valid' => $validSignature,
            'payload' => $payload,
            'status' => $validSignature ? 'processed' : 'failed',
            'error_message' => $validSignature ? null : 'Invalid webhook HMAC signature.',
            'processed_at' => $validSignature ? now()->utc() : null,
        ]);

        if (! $validSignature) {
            throw new EntitlementException('WEBHOOK_INVALID_SIGNATURE', 'Invalid webhook signature.', 401);
        }

        if (isset($payload['external_subscription_id'])) {
            $sub = Subscription::query()
                ->where('external_subscription_id', (string) $payload['external_subscription_id'])
                ->first();

            if ($sub !== null) {
                match ($eventType) {
                    'invoice.payment_failed' => $sub->forceFill([
                        'status' => SubscriptionStatus::PAST_DUE,
                        'grace_period_ends_at' => now()->utc()->addDays(7),
                    ])->save(),
                    'subscription.cancelled' => $sub->forceFill([
                        'status' => SubscriptionStatus::CANCELLED,
                        'cancelled_at' => now()->utc(),
                    ])->save(),
                    'invoice.paid' => $sub->forceFill([
                        'status' => SubscriptionStatus::ACTIVE,
                        'grace_period_ends_at' => null,
                    ])->save(),
                    default => null,
                };
            }
        }

        return $webhook;
    }

    private function resolveGateway(string $providerCode): PaymentGatewayInterface
    {
        return match ($providerCode) {
            'sandbox' => $this->sandboxGateway,
            default => throw new EntitlementException('PAYMENT_PROVIDER_UNAVAILABLE', "Gateway '{$providerCode}' is not configured.", 422),
        };
    }
}
