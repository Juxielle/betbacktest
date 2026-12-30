<?php

declare(strict_types=1);

namespace App\Domains\Administration;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AuditLogger
{
    /**
     * @param  array<string, mixed>|null  $before
     * @param  array<string, mixed>|null  $after
     */
    public function log(
        ?User $actor,
        string $action,
        string $targetType,
        ?string $targetId = null,
        ?string $reason = null,
        ?array $before = null,
        ?array $after = null,
        ?string $ipAddress = null,
    ): string {
        $uuid = (string) Str::uuid();

        DB::table('audit_logs')->insert([
            'uuid' => $uuid,
            'actor_id' => $actor?->id,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'reason' => $reason,
            'before_state' => $before !== null ? json_encode($before, JSON_THROW_ON_ERROR) : null,
            'after_state' => $after !== null ? json_encode($after, JSON_THROW_ON_ERROR) : null,
            'ip_address' => $ipAddress ?? request()->ip(),
            'created_at' => now()->utc(),
        ]);

        return $uuid;
    }
}
