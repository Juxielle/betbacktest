<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Shared\Support\DecimalMath as D;
use Illuminate\Support\Facades\DB;

final class Fixtures
{
    /** @return list<object> */
    public function upcoming(): array
    {
        $rows = DB::table('matches')->whereNull('result_at')->where('kickoff_at', '>', now())->when(app()->isProduction(), fn ($q) => $q->where('data_origin', '!=', 'synthetic_dev'))->orderBy('kickoff_at')->limit(100)->get();
        $latest = DB::table('odds_snapshots')
            ->whereIn('match_id', $rows->pluck('id'))
            ->where('captured_at', '<=', now())
            ->groupBy('match_id', 'selection')
            ->selectRaw('match_id, selection, MAX(captured_at) AS captured_at');
        $prices = DB::table('odds_snapshots as o')
            ->joinSub($latest, 'recent', fn ($join) => $join
                ->on('recent.match_id', '=', 'o.match_id')
                ->on('recent.selection', '=', 'o.selection')
                ->on('recent.captured_at', '=', 'o.captured_at'))
            ->orderBy('o.id')->get(['o.*'])->groupBy('match_id');
        $cutoff = now()->subMinutes((int) config('betlab.odds_staleness_max_minutes', 15))->toDateTimeString();

        return $rows->map(function (object $m) use ($prices, $cutoff): object {
            $m->odds = $prices->get($m->id, collect())
                ->filter(fn ($o) => $m->data_origin !== 'live_provider' || $o->captured_at >= $cutoff)
                ->map(fn ($o) => ['uuid' => $o->uuid, 'selection' => $o->selection, 'odds' => D::normalize((string) $o->odds, 4)])->values();
            unset($m->id);

            return $m;
        })->all();
    }
}
