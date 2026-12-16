<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin User
 */
final class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'uuid' => $this->uuid,
            'name' => $this->name,
            'email' => $this->email,
            'status' => $this->status->value,
            'locale' => $this->locale,
            'timezone' => $this->timezone,
            'email_verified' => $this->email_verified_at !== null,
            'last_login_at' => $this->last_login_at?->utc()->toIso8601String(),
            'created_at' => $this->created_at?->utc()->toIso8601String(),
            'profile' => $this->whenLoaded('profile', fn (): ?array => $this->profile === null ? null : [
                'first_name' => $this->profile->first_name,
                'last_name' => $this->profile->last_name,
                'display_name' => $this->profile->display_name,
                'country_code' => $this->profile->country_code,
                'avatar_url' => $this->profile->avatar_url,
                'bio' => $this->profile->bio,
                'experience_level' => $this->profile->experience_level,
            ]),
            'preferences' => $this->whenLoaded('preferences', fn (): ?array => $this->preferences === null ? null : [
                'locale' => $this->preferences->locale,
                'timezone' => $this->preferences->timezone,
                'display_currency' => $this->preferences->display_currency,
                'odds_format' => $this->preferences->odds_format->value,
                'default_staking_method' => $this->preferences->default_staking_method,
                'notification_channels' => $this->preferences->notification_channels,
                'quiet_hours_start' => $this->preferences->quiet_hours_start,
                'quiet_hours_end' => $this->preferences->quiet_hours_end,
            ]),
            'roles' => $this->whenLoaded('roles', fn (): array => $this->roles->pluck('slug')->values()->all()),
        ];
    }
}
