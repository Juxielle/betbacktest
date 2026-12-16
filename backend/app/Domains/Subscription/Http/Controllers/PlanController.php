<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Controllers;

use App\Domains\Subscription\Http\Resources\PlanResource;
use App\Domains\Subscription\Models\Plan;
use App\Http\Controllers\Controller;
use App\Shared\Http\ApiResponse;
use Illuminate\Http\JsonResponse;

final class PlanController extends Controller
{
    public function index(): JsonResponse
    {
        $plans = Plan::query()
            ->with('features')
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        return ApiResponse::success(PlanResource::collection($plans));
    }
}
