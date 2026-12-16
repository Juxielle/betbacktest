<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Middleware;

use App\Models\User;
use App\Shared\Http\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return ApiResponse::error('AUTH_UNAUTHENTICATED', 'Authentication required.', 401);
        }

        if ($user->isSuperAdmin() || $user->hasAnyRole($roles)) {
            return $next($request);
        }

        return ApiResponse::error(
            'FORBIDDEN_ROLE',
            'You do not have the required role to access this resource.',
            403,
            ['required_roles' => $roles],
        );
    }
}
