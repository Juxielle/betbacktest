<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Controllers;

use App\Domains\Identity\Http\Resources\UserDeviceResource;
use App\Domains\Identity\Services\ProfileService;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Shared\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class DeviceController extends Controller
{
    public function __construct(
        private readonly ProfileService $profileService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $devices = $user->devices()->orderByDesc('last_seen_at')->get();

        return ApiResponse::success(UserDeviceResource::collection($devices));
    }

    public function destroy(Request $request, string $uuid): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $revoked = $this->profileService->revokeDevice($user, $uuid);

        if (! $revoked) {
            return ApiResponse::error('DEVICE_NOT_FOUND', 'Device not found.', 404);
        }

        return ApiResponse::success(['revoked' => true, 'uuid' => $uuid]);
    }
}
