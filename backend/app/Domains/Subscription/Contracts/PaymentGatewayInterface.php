<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Contracts;

use App\Domains\Subscription\Models\Plan;
use App\Models\User;

/**
 * Provider-agnostic SaaS subscription payment gateway contract.
 * Strictly for software access subscriptions — NEVER stores card numbers, NEVER processes real betting funds.
 */
interface PaymentGatewayInterface
{
    public function code(): string;

    /**
     * @param  array<string, mixed>  $metadata
     * @return array{external_subscription_id: string, external_reference: string, status: string}
     */
    public function createSubscriptionCharge(
        User $user,
        Plan $plan,
        string $amount,
        string $currency,
        string $billingCycle,
        string $idempotencyKey,
        array $metadata = [],
    ): array;

    public function verifyWebhookSignature(string $rawPayload, string $signatureHeader): bool;
}
