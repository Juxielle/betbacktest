<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Controllers;

use App\Domains\Identity\Http\Requests\UpdatePreferencesRequest;
use App\Domains\Identity\Http\Requests\UpdateProfileRequest;
use App\Domains\Identity\Http\Resources\UserResource;
use App\Domains\Identity\Services\ProfileService;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Shared\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ProfileController extends Controller
{
    public function __construct(
        private readonly ProfileService $profileService,
    ) {}

    public function showProfile(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->load(['profile', 'preferences', 'roles']);

        return ApiResponse::success(new UserResource($user));
    }

    public function updateProfile(UpdateProfileRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();
        $updated = $this->profileService->updateProfile($user, $validated);

        return ApiResponse::success(new UserResource($updated));
    }

    public function showPreferences(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->load('preferences');
        $prefs = $user->preferences;

        return ApiResponse::success([
            'locale' => $prefs !== null ? $prefs->locale : (string) config('betlab.default_locale', 'fr'),
            'timezone' => $prefs !== null ? $prefs->timezone : 'UTC',
            'display_currency' => $prefs !== null ? $prefs->display_currency : (string) config('betlab.default_currency', 'EUR'),
            'odds_format' => $prefs !== null ? $prefs->odds_format : 'decimal',
            'notifications_email' => $prefs !== null ? $prefs->notifications_email : true,
            'notifications_push' => $prefs !== null ? $prefs->notifications_push : true,
            'notifications_in_app' => $prefs !== null ? $prefs->notifications_in_app : true,
            'quiet_hours_start' => $prefs?->quiet_hours_start,
            'quiet_hours_end' => $prefs?->quiet_hours_end,
        ]);
    }

    public function updatePreferences(UpdatePreferencesRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();
        $updated = $this->profileService->updatePreferences($user, $validated);

        return ApiResponse::success(new UserResource($updated));
    }
}
