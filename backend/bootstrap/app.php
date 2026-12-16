<?php

declare(strict_types=1);

use App\Domains\Identity\Http\Middleware\EnsurePermission;
use App\Domains\Identity\Http\Middleware\EnsureRole;
use App\Domains\Subscription\Exceptions\EntitlementException;
use App\Domains\Subscription\Http\Middleware\EnsurePlanFeature;
use App\Shared\Http\ApiResponse;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->alias([
            'role' => EnsureRole::class,
            'permission' => EnsurePermission::class,
            'plan.feature' => EnsurePlanFeature::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request): bool => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (EntitlementException $e) {
            return ApiResponse::error(
                $e->errorCode,
                $e->getMessage(),
                $e->statusCode,
                $e->details,
            );
        });
    })->create();
