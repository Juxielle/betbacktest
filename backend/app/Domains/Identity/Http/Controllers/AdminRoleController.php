<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Controllers;

use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Http\Requests\AssignRoleRequest;
use App\Domains\Identity\Http\Resources\RoleResource;
use App\Domains\Identity\Http\Resources\UserResource;
use App\Domains\Identity\Models\Role;
use App\Domains\Identity\Services\RbacService;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Shared\Http\ApiResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;

final class AdminRoleController extends Controller
{
    public function __construct(
        private readonly RbacService $rbacService,
    ) {}

    public function index(): JsonResponse
    {
        $roles = Role::query()->with('permissions')->orderBy('id')->get();

        return ApiResponse::success(RoleResource::collection($roles));
    }

    public function assignRole(AssignRoleRequest $request, string $userUuid): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $target = User::query()->where('uuid', $userUuid)->first();

        if ($target === null) {
            return ApiResponse::error('USER_NOT_FOUND', 'Target user not found.', 404);
        }

        /** @var array{role: string} $validated */
        $validated = $request->validated();
        $roleSlug = RoleSlug::from($validated['role']);

        try {
            $updated = $this->rbacService->assignRole($actor, $target, $roleSlug);
        } catch (AuthorizationException $e) {
            return ApiResponse::error('FORBIDDEN_PRIVILEGE_ESCALATION', $e->getMessage(), 403);
        }

        return ApiResponse::success(new UserResource($updated));
    }

    public function revokeRole(AssignRoleRequest $request, string $userUuid): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $target = User::query()->where('uuid', $userUuid)->first();

        if ($target === null) {
            return ApiResponse::error('USER_NOT_FOUND', 'Target user not found.', 404);
        }

        /** @var array{role: string} $validated */
        $validated = $request->validated();
        $roleSlug = RoleSlug::from($validated['role']);

        try {
            $updated = $this->rbacService->revokeRole($actor, $target, $roleSlug);
        } catch (AuthorizationException $e) {
            return ApiResponse::error('FORBIDDEN_PRIVILEGE_ESCALATION', $e->getMessage(), 403);
        }

        return ApiResponse::success(new UserResource($updated));
    }
}
