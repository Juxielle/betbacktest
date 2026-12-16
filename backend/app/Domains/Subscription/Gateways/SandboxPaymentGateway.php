<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Gateways;

use App\Domains\Subscription\Contracts\PaymentGatewayInterface;
use App\Domains\Subscription\Models\Plan;
use App\Models\User;
use Illuminate\Support\Str;

final class SandboxPaymentGateway implements PaymentGatewayInterface
{
    public function code(): string
    {
        return 'sandbox';
    }

    public function createSubscriptionCharge(
        User $user,
        Plan $plan,
        string $amount,
        string $currency,
        string $billingCycle,
        string $idempotencyKey,
        array $metadata = [],
    ): array {
        return [
            'external_subscription_id' => 'sbx_sub_'.Str::random(16),
            'external_reference' => 'sbx_tx_'.Str::random(16),
            'status' => 'succeeded',
        ];
    }

    public function verifyWebhookSignature(string $rawPayload, string $signatureHeader): bool
    {
        $secret = (string) config('betlab.payments.sandbox_webhook_secret', 'betlab_sandbox_webhook_secret');
        $expected = hash_hmac('sha256', $rawPayload, $secret);

        return hash_equals($expected, trim($signatureHeader));
    }
}
