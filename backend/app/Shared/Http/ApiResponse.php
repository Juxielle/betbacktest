<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

final class ApiResponse
{
    /**
     * @param  array<string, mixed>  $meta
     */
    public static function success(
        mixed $data,
        int $status = 200,
        array $meta = [],
    ): JsonResponse {
        return response()->json([
            'data' => $data,
            'meta' => array_merge([
                'request_id' => (string) request()->header('X-Request-Id', (string) Str::uuid()),
                'timestamp' => now()->utc()->toIso8601String(),
            ], $meta),
        ], $status);
    }

    /**
     * @param  array<string, mixed>  $details
     */
    public static function error(
        string $code,
        string $message,
        int $status = 400,
        array $details = [],
    ): JsonResponse {
        return response()->json([
            'error' => [
                'code' => $code,
                'message' => $message,
                'details' => $details,
                'request_id' => (string) request()->header('X-Request-Id', (string) Str::uuid()),
                'timestamp' => now()->utc()->toIso8601String(),
            ],
        ], $status);
    }
}
