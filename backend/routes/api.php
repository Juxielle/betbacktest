<?php

declare(strict_types=1);

use App\Domains\Backtesting\ResearchController;
use App\Domains\Identity\Http\Controllers\AdminRoleController;
use App\Domains\Identity\Http\Controllers\AuthController;
use App\Domains\Identity\Http\Controllers\DeviceController;
use App\Domains\Identity\Http\Controllers\ProfileController;
use App\Domains\Simulation\LabController;
use App\Domains\Subscription\Http\Controllers\PaymentWebhookController;
use App\Domains\Subscription\Http\Controllers\PlanController;
use App\Domains\Subscription\Http\Controllers\SubscriptionController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Shared\Http\ApiResponse;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::get('matches', [LabController::class, 'matches']);
    Route::get('verify-email/{id}/{hash}', [LabController::class, 'verify'])->middleware('signed')->name('verification.verify');
    // Public
    Route::get('/health', HealthController::class)->name('api.v1.health');
    Route::get('/plans', [PlanController::class, 'index'])->name('api.v1.plans.index');
    Route::post('/webhooks/payments/{provider}', [PaymentWebhookController::class, 'handle'])
        ->name('api.v1.webhooks.payments');

    // Authentication (rate limited)
    Route::prefix('auth')->middleware('throttle:30,1')->group(function (): void {
        Route::post('/register', [AuthController::class, 'register'])->name('api.v1.auth.register');
        Route::post('/login', [AuthController::class, 'login'])->name('api.v1.auth.login');
    });

    // Authenticated routes
    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('training', [LabController::class, 'training']);
        Route::get('training/model-history', [LabController::class, 'modelHistory']);
        Route::post('training/model-test', [LabController::class, 'modelTest'])->middleware('throttle:30,1');
        Route::get('training/dates', [LabController::class, 'trainingDates']);
        Route::get('training/competitions', [LabController::class, 'competitions']);
        Route::post('email/verification-notification', [LabController::class, 'send'])->middleware('throttle:3,1');
        Route::get('portfolios', [LabController::class, 'index']);
        Route::get('portfolios/{uuid}', [LabController::class, 'portfolio']);
        Route::post('staking/preview', [LabController::class, 'preview']);
        Route::post('portfolios', [LabController::class, 'create']);
        Route::put('portfolios/balance', [LabController::class, 'setBalance']);
        Route::get('portfolios/{uuid}/transactions', [LabController::class, 'transactions']);
        Route::get('tickets', [LabController::class, 'history']);
        Route::get('tickets/{uuid}', [LabController::class, 'show']);
        Route::post('tickets', [LabController::class, 'draft']);
        Route::post('tickets/{uuid}/validate', [LabController::class, 'confirm']);
        Route::post('tickets/{uuid}/cancel', [LabController::class, 'cancel']);
        Route::post('sync', [LabController::class, 'sync'])->middleware('throttle:30,1');
        Route::get('sync/pull', [LabController::class, 'pull']);
        Route::get('strategies', [ResearchController::class, 'index']);
        Route::post('strategies', [ResearchController::class, 'create']);
        Route::get('backtests', [ResearchController::class, 'history']);
        Route::get('backtests/{uuid}', [ResearchController::class, 'show']);
        Route::post('backtests', [ResearchController::class, 'run']);
        Route::prefix('auth')->group(function (): void {
            Route::get('/me', [AuthController::class, 'me'])->name('api.v1.auth.me');
            Route::post('/logout', [AuthController::class, 'logout'])->name('api.v1.auth.logout');
            Route::post('/logout-all', [AuthController::class, 'logoutAll'])->name('api.v1.auth.logout_all');
            Route::put('/password', [AuthController::class, 'updatePassword'])->name('api.v1.auth.password');
        });

        // Profile, preferences & devices
        Route::get('/profile', [ProfileController::class, 'showProfile'])->name('api.v1.profile.show');
        Route::put('/profile', [ProfileController::class, 'updateProfile'])->name('api.v1.profile.update');
        Route::get('/preferences', [ProfileController::class, 'showPreferences'])->name('api.v1.preferences.show');
        Route::put('/preferences', [ProfileController::class, 'updatePreferences'])->name('api.v1.preferences.update');
        Route::get('/devices', [DeviceController::class, 'index'])->name('api.v1.devices.index');
        Route::delete('/devices/{uuid}', [DeviceController::class, 'destroy'])->name('api.v1.devices.destroy');

        // Subscriptions, coupons & invoices
        Route::get('/subscription', [SubscriptionController::class, 'show'])->name('api.v1.subscription.show');
        Route::post('/subscriptions', [SubscriptionController::class, 'subscribe'])->name('api.v1.subscriptions.store');
        Route::post('/subscriptions/cancel', [SubscriptionController::class, 'cancel'])->name('api.v1.subscriptions.cancel');
        Route::post('/coupons/validate', [SubscriptionController::class, 'validateCoupon'])->name('api.v1.coupons.validate');
        Route::get('/invoices', [SubscriptionController::class, 'invoices'])->name('api.v1.invoices.index');

        // Server-side plan feature gate probe (Pro/Premium backtesting)
        Route::get('/entitlements/backtesting-access', fn () => ApiResponse::success(['allowed' => true]))
            ->middleware('plan.feature:backtesting_enabled')
            ->name('api.v1.entitlements.backtesting_access');

        // Admin RBAC management
        Route::prefix('admin')->group(function (): void {
            Route::get('/roles', [AdminRoleController::class, 'index'])
                ->middleware('permission:admin.roles.view')
                ->name('api.v1.admin.roles.index');
            Route::post('/users/{userUuid}/roles', [AdminRoleController::class, 'assignRole'])
                ->middleware('permission:admin.roles.manage')
                ->name('api.v1.admin.users.roles.assign');
            Route::delete('/users/{userUuid}/roles', [AdminRoleController::class, 'revokeRole'])
                ->middleware('permission:admin.roles.manage')
                ->name('api.v1.admin.users.roles.revoke');
        });
    });
});
