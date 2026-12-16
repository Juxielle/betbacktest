<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Resources;

use App\Domains\Subscription\Models\Plan;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Plan
 */
final class PlanResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'uuid' => $this->uuid,
            'slug' => $this->slug,
            'name' => $this->name,
            'description' => $this->description,
            'price_monthly' => (string) $this->price_monthly,
            'price_yearly' => (string) $this->price_yearly,
            'currency' => $this->currency,
            'trial_days' => $this->trial_days,
            'is_default' => $this->is_default,
            'sort_order' => $this->sort_order,
            'features' => $this->whenLoaded('features', fn (): array => $this->featureMap()),
        ];
    }
}
