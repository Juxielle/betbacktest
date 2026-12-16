<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Resources;

use App\Domains\Identity\Models\UserDevice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin UserDevice
 */
final class UserDeviceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'uuid' => $this->uuid,
            'device_uuid' => $this->device_uuid,
            'device_name' => $this->device_name,
            'platform' => $this->platform->value,
            'app_version' => $this->app_version,
            'last_seen_at' => $this->last_seen_at?->utc()->toIso8601String(),
            'revoked_at' => $this->revoked_at?->utc()->toIso8601String(),
            'is_active' => $this->revoked_at === null,
        ];
    }
}
