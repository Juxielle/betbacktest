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
        $rows = DB::table('matches')->whereNull('result_at')->where('kickoff_at', '>', now())->where(fn ($q) => $q->whereNull('league_id')->orWhere(fn ($q) => $q->where('phase', 'NS')->whereIn('league_id', DB::table('sports_leagues')->where('enabled', true)->select('id'))))->when(app()->isProduction(), fn ($q) => $q->where('data_origin', '!=', 'synthetic_dev'))->orderBy('kickoff_at')->limit(100)->get();

        return $this->prices($rows);
    }

    public const ESTIMATE = 'Estimation BETLAB';

    public const DAILY_SOURCE = 'The Odds API · ';

    public static function usable(object $m, object $quote): bool
    {
        if ($m->data_origin !== 'live_provider') {
            return true;
        }
        $stamp = now()->toDateTimeString();
        if ($m->result_at || $m->kickoff_at <= $stamp || $quote->captured_at > $stamp) {
            return false;
        }
        if ($m->league_id) {
            if ($m->phase !== 'NS' || $m->odds_checked_at !== $quote->captured_at || ! $quote->source_at || $quote->source_at > $stamp) {
                return false;
            }
            if ($quote->provider === self::ESTIMATE || str_starts_with((string) $quote->provider, self::DAILY_SOURCE)) {
                return true;
            }
        }

        return ($quote->source_at ?? $quote->captured_at) >= now()->subMinutes(config('betlab.odds_staleness_max_minutes', 15))->toDateTimeString();
    }

    public function prices($rows): array
    {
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

        $now = now()->timestamp;

        return $rows->map(function (object $m) use ($prices, $now): object {
            $m->odds = $prices->get($m->id, collect())
                ->filter(fn ($o) => self::usable($m, $o))
                ->map(fn ($o) => ['provider' => $o->provider, 'source_at' => $o->source_at, 'age_minutes' => $o->source_at ? max(0, (int) floor(($now - strtotime($o->source_at)) / 60)) : null, 'uuid' => $o->uuid, 'selection' => $o->selection, 'odds' => D::normalize((string) $o->odds, 4)])->values();
            unset($m->id);

            return $m;
        })->all();
    }
}
