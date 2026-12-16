<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Middleware;

use App\Models\User;
use App\Shared\Http\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsurePermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return ApiResponse::error('AUTH_UNAUTHENTICATED', 'Authentication required.', 401);
        }

        if ($user->hasPermission($permission)) {
            return $next($request);
        }

        return ApiResponse::error(
            'FORBIDDEN_PERMISSION',
            'You do not have permission to perform this action.',
            403,
            ['required_permission' => $permission],
        );
    }
}
