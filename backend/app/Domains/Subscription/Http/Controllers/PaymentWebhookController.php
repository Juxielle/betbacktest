<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Controllers;

use App\Domains\Subscription\Services\SubscriptionService;
use App\Http\Controllers\Controller;
use App\Shared\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PaymentWebhookController extends Controller
{
    public function __construct(
        private readonly SubscriptionService $subscriptionService,
    ) {}

    public function handle(Request $request, string $provider): JsonResponse
    {
        $rawPayload = $request->getContent();
        $signature = (string) $request->header('X-Betlab-Signature', '');
        /** @var array<string, mixed> $payload */
        $payload = $request->all();

        $webhook = $this->subscriptionService->handleWebhook($provider, $rawPayload, $signature, $payload);

        return ApiResponse::success([
            'webhook_uuid' => $webhook->uuid,
            'status' => $webhook->status,
        ]);
    }
}
