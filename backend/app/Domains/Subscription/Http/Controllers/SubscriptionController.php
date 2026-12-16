<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Controllers;

use App\Domains\Subscription\Enums\BillingCycle;
use App\Domains\Subscription\Http\Requests\SubscribeRequest;
use App\Domains\Subscription\Http\Requests\ValidateCouponRequest;
use App\Domains\Subscription\Http\Resources\InvoiceResource;
use App\Domains\Subscription\Http\Resources\PlanResource;
use App\Domains\Subscription\Http\Resources\SubscriptionResource;
use App\Domains\Subscription\Models\Invoice;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Services\EntitlementService;
use App\Domains\Subscription\Services\SubscriptionService;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Shared\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

final class SubscriptionController extends Controller
{
    public function __construct(
        private readonly SubscriptionService $subscriptionService,
        private readonly EntitlementService $entitlementService,
    ) {}

    public function show(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $subscription = $user->activeSubscription();
        $plan = $user->effectivePlan();

        return ApiResponse::success([
            'subscription' => $subscription !== null ? new SubscriptionResource($subscription) : null,
            'effective_plan' => $plan !== null ? new PlanResource($plan) : null,
            'entitlements' => $this->entitlementService->getFeatureMap($user),
        ]);
    }

    public function subscribe(SubscribeRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var array{plan_slug: string, billing_cycle: string, payment_provider?: string, coupon_code?: ?string} $validated */
        $validated = $request->validated();

        $plan = Plan::query()
            ->with('features')
            ->where('slug', $validated['plan_slug'])
            ->where('is_active', true)
            ->firstOrFail();

        $idempotencyKey = (string) ($request->header('Idempotency-Key') ?: Str::uuid());
        $providerCode = $validated['payment_provider'] ?? 'sandbox';

        $result = $this->subscriptionService->subscribe(
            user: $user,
            plan: $plan,
            cycle: BillingCycle::from($validated['billing_cycle']),
            providerCode: $providerCode,
            idempotencyKey: $idempotencyKey,
            couponCode: $validated['coupon_code'] ?? null,
        );

        return ApiResponse::success([
            'subscription' => new SubscriptionResource($result['subscription']),
            'invoice' => new InvoiceResource($result['invoice']),
        ], 201);
    }

    public function cancel(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $cancelled = $this->subscriptionService->cancelActiveSubscription($user);

        if ($cancelled === null) {
            return ApiResponse::error('SUBSCRIPTION_NOT_FOUND', 'No active subscription to cancel.', 404);
        }

        return ApiResponse::success(new SubscriptionResource($cancelled));
    }

    public function validateCoupon(ValidateCouponRequest $request): JsonResponse
    {
        /** @var array{code: string, plan_slug: string, billing_cycle: string} $validated */
        $validated = $request->validated();
        $plan = Plan::query()->where('slug', $validated['plan_slug'])->firstOrFail();

        $pricing = $this->subscriptionService->calculatePrice(
            plan: $plan,
            cycle: BillingCycle::from($validated['billing_cycle']),
            couponCode: $validated['code'],
        );

        return ApiResponse::success([
            'coupon_code' => $pricing['coupon']?->code,
            'subtotal' => $pricing['subtotal'],
            'discount' => $pricing['discount'],
            'total' => $pricing['total'],
            'currency' => $pricing['currency'],
        ]);
    }

    public function invoices(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $invoices = Invoice::query()
            ->where('user_id', $user->id)
            ->orderByDesc('issued_at')
            ->get();

        return ApiResponse::success(InvoiceResource::collection($invoices));
    }
}
