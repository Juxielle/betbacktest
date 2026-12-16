<?php

declare(strict_types=1);

namespace App\Domains\Backtesting;

use App\Domains\Simulation\Account;
use App\Domains\Simulation\Football;
use App\Domains\Subscription\Services\EntitlementService;
use App\Shared\Http\ApiResponse as Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

final class ResearchController
{
    public function __construct(private EntitlementService $plans) {}

    public function index(Request $r): JsonResponse
    {
        return Api::success(Account::owned($r->user(), 'strategies')->get(['uuid', 'name', 'rules']));
    }

    public function create(Request $r): JsonResponse
    {
        $odds = ['required', 'string', 'regex:/^\d{1,5}(\.\d{1,4})?$/', 'numeric', 'gt:1'];
        $rules = $r->validate(Conditions::rules() + ['name' => 'required|string|max:80', 'selection' => ['required', 'string', Rule::in(array_keys(Football::PRICES))], 'min_odds' => $odds, 'max_odds' => [...$odds, 'gte:min_odds'], 'stake' => ['required', 'string', 'regex:/^\d{1,8}(\.\d{1,2})?$/', 'numeric', 'gt:0']]);
        Conditions::validate($rules);
        $u = $r->user();

        return Account::locked($u, function () use ($rules, $u): JsonResponse {
            $this->plans->assertQuota($u, 'max_strategies', Account::owned($u, 'strategies')->count());
            $uuid = (string) Str::uuid();
            DB::table('strategies')->insert(['uuid' => $uuid, 'name' => $rules['name'], 'user_id' => $u->id, 'rules' => json_encode($rules + ['version' => 1, 'method' => 'fixed']), 'created_at' => now()]);

            return Api::success(['uuid' => $uuid, 'rules' => $rules], 201);
        });
    }

    public function history(Request $r): JsonResponse
    {
        return Api::success(Account::owned($r->user(), 'backtests')->latest('id')->simplePaginate(30, ['uuid', 'status', 'created_at']));
    }

    public function show(Request $r, string $uuid): JsonResponse
    {
        $row = Account::owned($r->user(), 'backtests')->where('uuid', $uuid)->firstOrFail();

        return Api::success(['uuid' => $uuid, 'status' => $row->status, 'parameters' => json_decode($row->parameters), 'report' => $row->report ? json_decode($row->report) : null]);
    }

    public function run(Request $r): JsonResponse
    {
        $u = $r->user();
        $key = Account::key($r);
        $params = $r->validate(['strategy_id' => 'required|uuid', 'from' => 'required|date_format:Y-m-d', 'to' => 'required|date_format:Y-m-d|after_or_equal:from', 'initial_capital' => ['required', 'string', 'regex:/^\d{1,9}(\.\d{1,2})?$/', 'numeric', 'gt:0'], 'walk_forward' => 'required|boolean', 'data_origin' => ['required', Rule::in(app()->environment('local', 'testing') ? ['verified_historical', 'synthetic_dev'] : ['verified_historical'])]]);

        return Account::locked($u, function () use ($u, $key, $params): JsonResponse {
            $old = Account::owned($u, 'backtests')->where('request_key', $key)->first();
            if ($old) {
                return Api::success(['uuid' => $old->uuid], 202);
            }
            $this->plans->assertFeature($u, 'backtesting_enabled');
            if ($params['walk_forward']) {
                $this->plans->assertFeature($u, 'walk_forward_enabled');
            }
            $this->plans->assertQuota($u, 'max_monthly_backtests', Account::owned($u, 'backtests')->where('status', '!=', 'failed')->where('created_at', '>=', now()->startOfMonth())->count());
            $strategy = Account::owned($u, 'strategies')->where('uuid', $params['strategy_id'])->firstOrFail();
            $params += ['rules' => json_decode($strategy->rules, true), 'as_of' => now()->toDateTimeString(), 'limit' => min(50000, $this->plans->getQuota($u, 'max_backtest_matches'))];
            $uuid = (string) Str::uuid();
            $id = DB::table('backtests')->insertGetId(['uuid' => $uuid, 'user_id' => $u->id, 'strategy_id' => $strategy->id, 'parameters' => json_encode($params), 'status' => 'queued', 'request_key' => $key, 'created_at' => now(), 'updated_at' => now()]);
            RunBacktestJob::dispatch($id)->afterCommit();

            return Api::success(['uuid' => $uuid], 202);
        });
    }
}
