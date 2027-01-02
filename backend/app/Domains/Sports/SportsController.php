<?php

declare(strict_types=1);

namespace App\Domains\Sports;

use App\Domains\Simulation\Fixtures;
use App\Shared\Http\ApiResponse as Api;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

final class SportsController
{
    public function index(Request $r, Fixtures $fixtures)
    {
        $r->validate(['date' => 'nullable|date_format:Y-m-d', 'league' => 'nullable|integer', 'favorites' => 'sometimes|array|max:50', 'favorites.*' => 'integer|min:1', 'only_favorites' => 'sometimes|boolean', 'first_day' => 'sometimes|boolean', 'view' => 'required|in:next,current,finished']);
        $q = DB::table('matches as m')->join('sports_leagues as l', 'm.league_id', '=', 'l.id')->where('l.enabled', true)
            ->select('m.*', 'l.name as competitionName')
            ->when($r->league, fn ($q) => $q->where('league_id', $r->league));
        $favorites = array_map('intval', $r->input('favorites', []));
        if ($r->boolean('only_favorites')) {
            $q->whereIn('league_id', $favorites);
        } elseif ($favorites && ! $r->league) {
            $q->orderByRaw('CASE WHEN league_id IN ('.implode(',', $favorites).') THEN 0 ELSE 1 END');
        }
        match ($r->view) {
            'finished' => $q->whereNotNull('result_at')->orderByDesc('kickoff_at'),
            'next' => $q->whereNull('result_at')->where('kickoff_at', '>', now())->whereIn('phase', ['NS', 'TBD'])->orderBy('kickoff_at'),
            'current' => $q->whereNull('result_at')->where(fn ($q) => $q->where('kickoff_at', '<=', now())->orWhereNotIn('phase', ['NS', 'TBD']))->orderByDesc('kickoff_at'),
        };

        $today = CarbonImmutable::today('Africa/Libreville');
        $start = $r->view === 'next' ? $today : $today->subDays(6);
        $days = (clone $q)->reorder()->where('kickoff_at', '>=', $start->utc())->where('kickoff_at', '<', $start->addDays(7)->utc())
            ->pluck('kickoff_at')->map(fn ($time) => CarbonImmutable::parse($time, 'UTC')->setTimezone('Africa/Libreville')->toDateString())
            ->countBy()->sortKeys()->map(fn ($count, $date) => ['date' => $date, 'count' => $count])->values();
        $selected = $r->date ?: ($r->boolean('first_day') && $r->view === 'next' ? ($days->first()['date'] ?? null) : null);
        if ($selected) {
            $day = CarbonImmutable::parse($selected, 'Africa/Libreville');
            $q->where('kickoff_at', '>=', $day->utc())->where('kickoff_at', '<', $day->addDay()->utc());
        }

        return Api::success(['selected_date' => $selected, 'today' => $today->toDateString(), 'days' => $days, 'leagues' => DB::table('sports_leagues')->where('enabled', true)->orderBy('name')->get(['id', 'name']),
            'matches' => $fixtures->prices($q->limit(100)->get()), 'configured' => (bool) config('betlab.providers.api_football.api_key')]);
    }

    public function history()
    {
        $games = DB::table('matches')->whereNotNull('league_id')->where('void', false)
            ->where('review', false)->where('result_at', '<=', now())->where('kickoff_at', '<', today())
            ->orderByDesc('kickoff_at')->limit(500)->get()->reverse();
        $prices = DB::table('odds_snapshots as o')->join('matches as m', 'o.match_id', '=', 'm.id')
            ->where(fn ($q) => $q->whereNull('o.provider')->orWhere('o.provider', '!=', Fixtures::ESTIMATE))->whereIn('match_id', $games->pluck('id'))->whereIn('selection', ['1', 'X', '2'])
            ->whereColumn('captured_at', '<', 'm.kickoff_at')->orderBy('captured_at')
            ->get(['match_id', 'selection', 'o.uuid', 'odds'])->groupBy('match_id');

        return Api::success($games->map(function ($m) use ($prices) {
            $book = $prices->get($m->id, collect())->keyBy('selection')->map(fn ($o) => ['uuid' => $o->uuid, 'odds' => $o->odds]);

            return ['id' => $m->uuid, 'home' => $m->home, 'away' => $m->away, 'date' => str_replace(' ', 'T', $m->kickoff_at).'Z',
                'prices' => (object) $book->all(), 'score' => [$m->home_score, $m->away_score]];
        })->values());
    }

    public function status()
    {
        return Api::success(['leagues' => DB::table('sports_leagues')->get(), 'last' => Cache::get('sports.run'), 'error' => Cache::get('sports.error'),
            'pending' => DB::table('tickets')->where('status', 'validated')->count(),
            'review' => DB::table('matches')->where('review', true)->selectRaw('COALESCE(fixture_id,odds_event_id) as fixture_id, home, away')->get(),
            'missing' => DB::table('matches')->where('phase', 'NS')->whereBetween('kickoff_at', [now(), now()->addDay()])
                ->whereNotExists(fn ($q) => $q->from('odds_snapshots')->whereColumn('match_id', 'matches.id')->whereColumn('captured_at', 'matches.odds_checked_at')->where(fn ($p) => $p->where('provider', Fixtures::ESTIMATE)->orWhere('provider', 'like', Fixtures::DAILY_SOURCE.'%')->orWhere('source_at', '>=', now()->subMinutes(config('betlab.odds_staleness_max_minutes', 15)))))->count(),
            'football' => config('betlab.providers.api_football.api_key') ? SportsSync::quota() : null,
            'oddsToday' => SportsSync::oddsToday(),
            'odds' => config('betlab.providers.the_odds_api.api_key') ? SportsSync::quota(true) : null]);
    }

    public function configure(Request $r)
    {
        $data = $r->validate(['league' => 'sometimes|integer|exists:sports_leagues,id', 'enabled' => 'required_with:league|boolean']);
        if (isset($data['league'])) {
            DB::table('sports_leagues')->where('id', $data['league'])->update(['enabled' => $data['enabled'], 'synced_at' => null]);
        }
        Cache::put('sports.refresh', true, 3600);

        return $this->status();
    }
}
