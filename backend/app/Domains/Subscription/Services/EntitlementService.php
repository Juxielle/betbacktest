<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Services;

use App\Domains\Subscription\Exceptions\EntitlementException;
use App\Models\User;

/**
 * Server-authoritative entitlement & quota engine.
 * Reads limits exclusively from database `plans` & `plan_features` — zero hardcoded quotas.
 */
final class EntitlementService
{
    /** @return array<string, bool|int|string> */
    public function getFeatureMap(User $user): array
    {
        $plan = $user->effectivePlan();

        return $plan !== null ? $plan->featureMap() : [];
    }

    public function hasFeature(User $user, string $featureKey): bool
    {
        if ($user->isSuperAdmin()) {
            return true;
        }

        $features = $this->getFeatureMap($user);
        $value = $features[$featureKey] ?? false;

        if (is_bool($value)) {
            return $value;
        }

        if (is_int($value)) {
            return $value > 0;
        }

        return in_array(strtolower((string) $value), ['1', 'true', 'yes'], true);
    }

    public function getQuota(User $user, string $featureKey): int
    {
        if ($user->isSuperAdmin()) {
            return PHP_INT_MAX;
        }

        $features = $this->getFeatureMap($user);
        $value = $features[$featureKey] ?? 0;

        return is_int($value) ? $value : (int) $value;
    }

    public function assertFeature(User $user, string $featureKey): void
    {
        if (! $this->hasFeature($user, $featureKey)) {
            $plan = $user->effectivePlan();

            throw new EntitlementException(
                errorCode: 'PLAN_UPGRADE_REQUIRED',
                message: "Feature '{$featureKey}' requires a higher subscription plan.",
                statusCode: 403,
                details: [
                    'required_feature' => $featureKey,
                    'current_plan' => $plan !== null ? $plan->slug : 'free',
                ],
            );
        }
    }

    public function assertQuota(User $user, string $featureKey, int $currentUsage): void
    {
        $limit = $this->getQuota($user, $featureKey);

        if ($currentUsage >= $limit) {
            $plan = $user->effectivePlan();

            throw new EntitlementException(
                errorCode: 'QUOTA_EXCEEDED',
                message: "Quota limit reached for '{$featureKey}'.",
                statusCode: 403,
                details: [
                    'feature_key' => $featureKey,
                    'current_usage' => $currentUsage,
                    'limit' => $limit,
                    'current_plan' => $plan !== null ? $plan->slug : 'free',
                ],
            );
        }
    }
}
