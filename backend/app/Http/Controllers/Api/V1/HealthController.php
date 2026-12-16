<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Throwable;

final class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $mysqlStatus = 'ok';
        try {
            DB::connection()->getPdo();
            DB::select('SELECT 1');
        } catch (Throwable $e) {
            $mysqlStatus = 'error';
        }

        $redisStatus = 'ok';
        try {
            $pong = Redis::connection()->ping();
            if (! $pong) {
                $redisStatus = 'error';
            }
        } catch (Throwable $e) {
            $redisStatus = 'error';
        }

        $healthy = $mysqlStatus === 'ok' && $redisStatus === 'ok';

        return response()->json([
            'data' => [
                'status' => $healthy ? 'healthy' : 'degraded',
                'app_name' => config('betlab.app_name'),
                'virtual_only' => config('betlab.virtual_only'),
                'supported_locales' => config('betlab.supported_locales'),
                'supported_currencies' => config('betlab.supported_currencies'),
                'services' => [
                    'mysql' => $mysqlStatus,
                    'redis' => $redisStatus,
                ],
            ],
            'meta' => [
                'api_version' => 'v1',
                'timestamp' => now()->utc()->toIso8601String(),
            ],
        ], $healthy ? 200 : 503);
    }
}
