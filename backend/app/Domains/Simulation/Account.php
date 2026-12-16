<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class Account
{
    public static function locked(User $user, callable $action): mixed
    {
        return DB::transaction(function () use ($user, $action): mixed {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->firstOrFail();

            return $action();
        }, 3);
    }

    public static function owned(User $user, string $table): Builder
    {
        return DB::table($table)->where('user_id', $user->id);
    }

    public static function key(Request $r): string
    {
        return validator(['key' => $r->header('Idempotency-Key')], ['key' => 'required|uuid'])->validate()['key'];
    }
}
