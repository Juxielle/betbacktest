<?php

declare(strict_types=1);

namespace App\Domains\Backtesting;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

final class RunBacktestJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $timeout = 75;

    public function __construct(public int $id)
    {
        $this->onQueue(config('betlab.backtesting.queue', 'backtests'));
    }

    public function handle(Engine $engine): void
    {
        $query = DB::table('backtests')->where('id', $this->id)->whereIn('status', ['queued', 'running']);
        $run = $query->first();
        if (! $run) {
            return;
        }
        $query->update(['status' => 'running', 'updated_at' => now()]);
        $report = $engine->simulate(json_decode($run->parameters, true, 512, JSON_THROW_ON_ERROR));
        $query->update(['status' => 'completed', 'updated_at' => now(), 'report' => json_encode($report, JSON_THROW_ON_ERROR)]);
    }

    public function failed(?\Throwable $e): void
    {
        DB::table('backtests')->where('id', $this->id)->whereIn('status', ['queued', 'running'])->update(['status' => 'failed', 'updated_at' => now()]);
    }
}
