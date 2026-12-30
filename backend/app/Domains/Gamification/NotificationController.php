<?php

declare(strict_types=1);

namespace App\Domains\Gamification;

use App\Models\User;
use App\Shared\Http\ApiResponse as Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class NotificationController
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $items = $user->notifications()->latest()->limit(50)->get()->map(static fn ($n): array => [
            'id' => (string) $n->id,
            'type' => (string) $n->type,
            'data' => $n->data,
            'read_at' => $n->read_at?->utc()->toIso8601String(),
            'created_at' => $n->created_at?->utc()->toIso8601String(),
        ])->all();

        return Api::success([
            'unread_count' => $user->unreadNotifications()->count(),
            'items' => $items,
        ]);
    }

    public function markRead(Request $request, string $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $notification = $user->notifications()->where('id', $id)->first();
        if ($notification === null) {
            return Api::error('NOTIFICATION_NOT_FOUND', 'Notification not found.', 404);
        }

        $notification->markAsRead();

        return Api::success(['id' => $id, 'read' => true]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->unreadNotifications()->update(['read_at' => now()->utc()]);

        return Api::success(['marked_all_read' => true]);
    }
}
