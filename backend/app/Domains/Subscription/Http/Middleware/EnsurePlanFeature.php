<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Middleware;

use App\Domains\Subscription\Services\EntitlementService;
use App\Models\User;
use App\Shared\Http\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsurePlanFeature
{
    public function __construct(
        private readonly EntitlementService $entitlements,
    ) {}

    public function handle(Request $request, Closure $next, string $featureKey): Response
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return ApiResponse::error('AUTH_UNAUTHENTICATED', 'Authentication required.', 401);
        }

        if ($this->entitlements->hasFeature($user, $featureKey)) {
            return $next($request);
        }

        $plan = $user->effectivePlan();

        return ApiResponse::error(
            'PLAN_UPGRADE_REQUIRED',
            'Your current subscription plan does not include this feature.',
            403,
            [
                'required_feature' => $featureKey,
                'current_plan' => $plan !== null ? $plan->slug : 'free',
            ],
        );
    }
}
