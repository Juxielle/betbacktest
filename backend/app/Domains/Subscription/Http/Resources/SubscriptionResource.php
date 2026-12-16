<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Resources;

use App\Domains\Subscription\Models\Subscription;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Subscription
 */
final class SubscriptionResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'uuid' => $this->uuid,
            'status' => $this->status->value,
            'billing_cycle' => $this->billing_cycle->value,
            'trial_ends_at' => $this->trial_ends_at?->utc()->toIso8601String(),
            'current_period_start' => $this->current_period_start?->utc()->toIso8601String(),
            'current_period_end' => $this->current_period_end?->utc()->toIso8601String(),
            'cancelled_at' => $this->cancelled_at?->utc()->toIso8601String(),
            'grace_period_ends_at' => $this->grace_period_ends_at?->utc()->toIso8601String(),
            'plan' => new PlanResource($this->whenLoaded('plan')),
        ];
    }
}
