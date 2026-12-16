<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Controllers;

use App\Domains\Identity\Http\Requests\LoginRequest;
use App\Domains\Identity\Http\Requests\RegisterRequest;
use App\Domains\Identity\Http\Requests\UpdatePasswordRequest;
use App\Domains\Identity\Http\Resources\UserDeviceResource;
use App\Domains\Identity\Http\Resources\UserResource;
use App\Domains\Identity\Services\AuthService;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Shared\Http\ApiResponse;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

final class AuthController extends Controller
{
    public function __construct(
        private readonly AuthService $authService,
    ) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        /** @var array{name: string, email: string, password: string, locale?: string, timezone?: string, display_currency?: string, device_uuid?: string, device_name?: string, platform?: string, app_version?: string} $validated */
        $validated = $request->validated();
        $validated['browser_session'] = $this->isBrowser($request);
        $result = $this->authService->register($validated);
        if ($validated['browser_session']) {
            return $this->startSession($request, $result['user'], 201);
        }

        return ApiResponse::success([
            'user' => new UserResource($result['user']),
            'token' => $result['token'],
            'token_type' => 'Bearer',
            'device' => $result['device'] !== null ? new UserDeviceResource($result['device']) : null,
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        /** @var array{email: string, password: string, device_uuid?: string, device_name?: string, platform?: string, app_version?: string} $validated */
        $validated = $request->validated();
        $validated['browser_session'] = $this->isBrowser($request);

        try {
            $result = $this->authService->login($validated);
        } catch (AuthenticationException $e) {
            if ($e->getMessage() === 'AUTH_ACCOUNT_RESTRICTED') {
                return ApiResponse::error(
                    'AUTH_ACCOUNT_RESTRICTED',
                    'This account is currently suspended or restricted.',
                    403,
                );
            }

            return ApiResponse::error(
                'AUTH_INVALID_CREDENTIALS',
                'Invalid email or password.',
                401,
            );
        }

        if ($validated['browser_session']) {
            return $this->startSession($request, $result['user'], 200);
        }

        return ApiResponse::success([
            'user' => new UserResource($result['user']),
            'token' => $result['token'],
            'token_type' => 'Bearer',
            'device' => $result['device'] !== null ? new UserDeviceResource($result['device']) : null,
        ]);
    }

    private function isBrowser(Request $request): bool
    {
        return $request->hasSession() && $request->input('platform') === 'web';
    }

    private function startSession(Request $request, User $user, int $status): JsonResponse
    {
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return ApiResponse::success(['user' => new UserResource($user)], $status);
    }

    private function endSession(Request $request): void
    {
        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }
    }

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->load(['profile', 'preferences', 'roles']);

        return ApiResponse::success([
            'user' => new UserResource($user),
            'permissions' => $user->permissionSlugs(),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->authService->logoutCurrentToken($user);
        $this->endSession($request);

        return ApiResponse::success(['logged_out' => true]);
    }

    public function logoutAll(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->authService->logoutAllDevices($user);
        $this->endSession($request);

        return ApiResponse::success(['logged_out_all' => true]);
    }

    public function updatePassword(UpdatePasswordRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var array{current_password: string, password: string} $validated */
        $validated = $request->validated();

        $updated = $this->authService->updatePassword(
            $user,
            $validated['current_password'],
            $validated['password'],
        );

        if (! $updated) {
            return ApiResponse::error(
                'AUTH_INVALID_CURRENT_PASSWORD',
                'The current password is incorrect.',
                422,
            );
        }

        return ApiResponse::success(['password_updated' => true]);
    }
}
