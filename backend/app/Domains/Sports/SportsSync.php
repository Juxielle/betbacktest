<?php

declare(strict_types=1);

namespace App\Domains\Sports;

use App\Domains\Simulation\Fixtures;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

final class SportsSync
{
    private const int SCORE_DELAY_MINUTES = 105;

    private int $pendingScoreCredits = 0;

    public function __construct(private FeedStore $store) {}

    public static function quota(bool $extra = false): array
    {
        $period = $extra ? now()->format('Y-m') : now()->format('Y-m-d');
        $max = config('betlab.providers.'.($extra ? 'the_odds_api.monthly_quota' : 'api_football.daily_quota'));

        return ['period' => $period, 'used' => DB::table('sports_usage')->where('period', $period)->value('used') ?? 0, 'max' => $max];
    }

    public static function oddsToday(): array
    {
        $period = 'odds:'.now('Africa/Libreville')->toDateString();

        return ['period' => $period, 'used' => DB::table('sports_usage')->where('period', $period)->value('used') ?? 0,
            'max' => config('betlab.providers.the_odds_api.daily_quota')];
    }

    // Check both limits under lock before spending any credits, including forced runs.
    private function claimCredits(bool $extra, int $cost, bool $reserve, ?int $oddsLeague): bool
    {
        if ($cost === 0) {
            return true;
        }
        $limits = [self::quota($extra)];
        if ($extra) {
            $limits[] = self::oddsToday();
        }

        return DB::transaction(function () use ($limits, $cost, $reserve, $extra, $oddsLeague) {
            foreach ($limits as $index => $limit) {
                $period = $limit['period'];
                DB::table('sports_usage')->insertOrIgnore(['period' => $period]);
                $used = DB::table('sports_usage')->where('period', $period)->lockForUpdate()->value('used');
                $keepForScores = $reserve && (! $extra || $index === 1) ? (int) ceil($limit['max'] * .35) : 0;
                if ($extra && $index === 1 && $reserve) {
                    $keepForScores = max($keepForScores, $this->pendingScoreCredits);
                }
                if ($used + $cost > $limit['max'] - $keepForScores) {
                    return false;
                }
            }
            if ($oddsLeague !== null) {
                $start = now('Africa/Libreville')->startOfDay()->utc();
                $claimed = DB::table('sports_leagues')->where('id', $oddsLeague)
                    ->where(fn ($q) => $q->whereNull('odds_checked_at')->orWhere('odds_checked_at', '<', $start))
                    ->update(['odds_checked_at' => now()]);
                if (! $claimed) {
                    return false;
                }
            }
            DB::table('sports_usage')->whereIn('period', array_column($limits, 'period'))->increment('used', $cost);

            return true;
        }, 3);
    }

    private function fetch(string $path, array $params, bool $extra = false, bool $reserve = false, ?int $oddsLeague = null): ?array
    {
        $cfg = config('betlab.providers.'.($extra ? 'the_odds_api' : 'api_football'));
        if (! $cfg['api_key']) {
            return null;
        }
        $cost = ! $extra ? 1 : match (true) {
            str_ends_with($path, '/events') => 0,
            str_ends_with($path, '/scores') => 2,
            default => 3
        };
        if (! $this->claimCredits($extra, $cost, $reserve || ($extra && $cost === 3), $oddsLeague)) {
            return null;
        }
        try {
            $client = Http::acceptJson()->withoutRedirecting()->timeout($cfg['timeout_seconds']);
            if ($extra) {
                $params['apiKey'] = $cfg['api_key'];
            } else {
                $client->withHeaders(['x-apisports-key' => $cfg['api_key']]);
            }
            $r = $client->get($cfg['base_url'].'/'.$path, $params);
            $json = $r->json();
            if (! $extra && $path === 'fixtures' && isset($params['season'],$json['errors']['plan'])) {
                Cache::put('sports.blocked.'.$params['season'], true, 86400);
                Cache::put('sports.error', now()->toDateTimeString().' UTC · Saison exclue du forfait API-Football. Calendrier de secours The Odds API.', 86400);

                return null;
            }
            if (! $r->successful() || ! is_array($json) || ! empty($json['errors']) || ! is_array($extra ? $json : ($json['response'] ?? null))) {
                throw new \RuntimeException;
            }

            return $extra ? $json : $json['response'];
        } catch (\Throwable) {
            Cache::put('sports.error', now()->toDateTimeString().' UTC · '.$path.' · '.(isset($r) ? 'HTTP '.$r->status().' ou réponse invalide' : 'connexion impossible'), 86400);
            Cache::put('sports.cooldown', true, 300);

            return null;
        }
    }

    public function run(bool $force = false): string
    {
        if (! config('betlab.providers.api_football.api_key')) {
            return 'API_FOOTBALL_KEY absente';
        }
        $lock = Cache::lock('sports.sync', 600);
        if (! $lock->get()) {
            return 'Synchronisation déjà active';
        }
        try {
            if (! $force && Cache::has('sports.cooldown')) {
                return 'Fournisseur en pause';
            }
            if ($force) {
                Cache::forget('sports.cooldown');
            }
            $force = $force || Cache::pull('sports.refresh', false);
            $this->pendingScoreCredits = 0;
            $this->eventScores();
            $this->scores($force);
            $this->calendar($force);
            $this->markets($force);
            Cache::put('sports.run', now()->toDateTimeString(), 172800);

            return 'Cycle terminé';
        } finally {
            $lock->release();
        }
    }

    private static function pendingEvents(): Builder
    {
        return DB::table('matches')->whereNotNull('odds_event_id')->whereNull('fixture_id')
            ->whereNull('result_at')->where('phase', '!=', 'CHECK');
    }

    private static function scoreDay(object $match): string
    {
        return CarbonImmutable::parse($match->kickoff_at, 'UTC')->setTimezone('Africa/Libreville')->toDateString();
    }

    /** @return array<string, string> Estimated UTC score times by match UUID. */
    public static function scoreTimes(Collection $matches): array
    {
        $open = $matches->filter(fn ($m) => ! $m->result_at && $m->phase !== 'CHECK' && $m->kickoff_at);
        $events = $open->filter(fn ($m) => $m->odds_event_id && ! $m->fixture_id);
        $last = [];
        if ($events->isNotEmpty()) {
            $days = $events->map(fn ($m) => self::scoreDay($m));
            $fixtures = self::pendingEvents()->whereIn('league_id', $events->pluck('league_id')->unique())
                ->where('kickoff_at', '>=', CarbonImmutable::parse($days->min(), 'Africa/Libreville')->utc())
                ->where('kickoff_at', '<', CarbonImmutable::parse($days->max(), 'Africa/Libreville')->addDay()->utc())
                ->orderBy('kickoff_at')->get(['league_id', 'kickoff_at']);
            foreach ($fixtures as $fixture) {
                $last[$fixture->league_id][self::scoreDay($fixture)] = $fixture->kickoff_at;
            }
        }
        $times = [];
        foreach ($open as $m) {
            $kickoff = $m->fixture_id ? $m->kickoff_at : ($last[$m->league_id][self::scoreDay($m)] ?? $m->kickoff_at);
            $times[$m->uuid] = CarbonImmutable::parse($kickoff, 'UTC')->addMinutes(self::SCORE_DELAY_MINUTES)->toIso8601String();
        }

        return $times;
    }

    private function eventScores(): void
    {
        if (! config('betlab.providers.the_odds_api.api_key')) {
            return;
        }
        $now = now();
        $start = now('Africa/Libreville')->startOfDay()->utc();
        $cutoff = $now->copy()->subDays(3);
        $pending = self::pendingEvents();
        (clone $pending)->where('kickoff_at', '<', $cutoff)->update(['review' => true, 'phase' => 'CHECK']);
        $games = $pending->whereBetween('kickoff_at', [$cutoff, $start->copy()->addDay()->subSecond()])
            ->orderBy('kickoff_at')->get(['uuid', 'league_id', 'kickoff_at']);
        if ($games->isEmpty()) {
            return;
        }

        // Avoid scanning tickets when no result is due and the usual six credits cover every league.
        if ($games->first()->kickoff_at > $now->copy()->subMinutes(self::SCORE_DELAY_MINUTES)->toDateTimeString()
            && 2 * $games->pluck('league_id')->unique()->count() <= ceil(config('betlab.providers.the_odds_api.daily_quota') * .35)) {
            return;
        }

        $tickets = [];
        foreach (DB::table('tickets')->where('status', 'validated')->select('selections')->cursor() as $ticket) {
            foreach (json_decode($ticket->selections, true) as $leg) {
                if (isset($leg['match_id'])) {
                    $tickets[$leg['match_id']] = ($tickets[$leg['match_id']] ?? 0) + 1;
                }
            }
        }
        $leagues = DB::table('sports_leagues')->whereIn('id', $games->pluck('league_id'))->whereNotNull('sport_key')->get()->keyBy('id');
        $ready = [];
        $later = [];
        foreach ($games->groupBy('league_id') as $id => $fixtures) {
            if (! isset($leagues[$id])) {
                continue;
            }
            $days = $fixtures->groupBy(fn ($m) => self::scoreDay($m));
            $priority = 0;
            $first = null;
            foreach ($days as $matches) {
                $count = $matches->sum(fn ($m) => $tickets[$m->uuid] ?? 0);
                if ($matches->last()->kickoff_at > $now->copy()->subMinutes(self::SCORE_DELAY_MINUTES)->toDateTimeString()) {
                    if ($count && $matches->last()->kickoff_at < $start->copy()->addDay()->subMinutes(self::SCORE_DELAY_MINUTES)->toDateTimeString()) {
                        $later[$id] = true;
                    }

                    continue;
                }
                $priority += $count;
                $first ??= $matches->first()->kickoff_at;
            }
            if (! $first || Cache::has('sports.results.'.$id)) {
                continue;
            }
            if (! $priority && isset($later[$id])) {
                continue;
            }
            $ready[] = ['id' => $id, 'tickets' => $priority, 'first' => $first];
        }
        $this->pendingScoreCredits = 2 * count($later);
        usort($ready, fn ($a, $b) => ($b['tickets'] <=> $a['tickets']) ?: strcmp($a['first'], $b['first']));
        foreach ($ready as $item) {
            $league = $leagues[$item['id']];
            if (! $item['tickets']) {
                $budget = self::oddsToday();
                if (2 + $this->pendingScoreCredits > $budget['max'] - $budget['used']) {
                    break;
                }
            }
            $rows = $this->fetch("sports/{$league->sport_key}/scores", ['daysFrom' => 3], true);
            if ($rows === null) {
                break;
            }
            Cache::put('sports.results.'.$league->id, true, 3600);
            foreach ($rows as $row) {
                if (! empty($row['scores'])) {
                    $this->store->event($row, $league);
                }
            }
        }
    }

    private function scores(bool $force): void
    {
        $interval = max(1, (int) ceil(600 / max(1, config('betlab.providers.api_football.daily_quota') * .35)));
        $due = DB::table('matches')->whereNotNull('fixture_id')->whereNull('result_at')
            ->where('kickoff_at', '<=', now()->addMinutes(5))
            ->when(! $force, fn ($q) => $q->where('checked_at', '<=', now()->subMinutes($interval)))
            ->where(fn ($q) => $q->where('kickoff_at', '>=', now()->subHours(5))->orWhere('checked_at', '<=', now()->subHours(6)))
            ->orderBy('checked_at')->limit(20)->pluck('league_id', 'fixture_id');
        if (! $due->count()) {
            return;
        }
        $ids = $due->keys()->all();
        $rows = $this->fetch('fixtures', count($ids) === 1 ? ['id' => $ids[0]] : ['ids' => implode('-', $ids)]);
        foreach ($rows ?? [] as $row) {
            $id = $row['fixture']['id'];
            if (isset($due[$id])) {
                $this->store->fixture($row, $due[$id]);
            }
        }
    }

    private function calendar(bool $force): void
    {
        $leagues = DB::table('sports_leagues')->where('enabled', true)->orderBy('synced_at')->get();
        if ($leagues->isEmpty()) {
            return;
        }
        if ($force || ! Cache::has('sports.seasons')) {
            $rows = $this->fetch('leagues', ['current' => 'true'], reserve: true);
            if ($rows === null) {
                return;
            }
            foreach ($rows as $row) {
                foreach ($row['seasons'] as $season) {
                    if (! $season['current']) {
                        continue;
                    }
                    DB::table('sports_leagues')->where('id', $row['league']['id'])
                        ->where(fn ($q) => $q->whereNull('season')->orWhere('season', '!=', $season['year']))
                        ->update(['season' => $season['year'], 'synced_at' => null]);
                }
            }
            Cache::put('sports.seasons', true, 86400);
            $leagues = DB::table('sports_leagues')->where('enabled', true)->orderBy('synced_at')->get();
        }
        foreach ($leagues as $l) {
            if (! $l->season || (! $force && $l->synced_at > now()->subHours(6)->toDateTimeString())) {
                continue;
            }
            $blocked = 'sports.blocked.'.$l->season;
            $rows = Cache::has($blocked) ? null : $this->fetch('fixtures', ['league' => $l->id, 'season' => $l->season], reserve: true);
            if (Cache::has($blocked)) {
                if (! $l->sport_key || ! config('betlab.providers.the_odds_api.api_key')) {
                    continue;
                }
                $events = $this->fetch("sports/{$l->sport_key}/events", [], true);
                if ($events === null) {
                    break;
                }
                foreach ($events as $event) {
                    $this->store->event($event, $l);
                }
                $rows = [];
            }
            if ($rows === null) {
                break;
            }
            foreach ($rows as $row) {
                $this->store->fixture($row, $l->id);
            }
            DB::table('sports_leagues')->where('id', $l->id)->update(['synced_at' => now()]);
            if (! $force) {
                break;
            }
        }
    }

    private function dailyMarkets(): void
    {
        if (! config('betlab.providers.the_odds_api.api_key')) {
            return;
        }
        $start = now('Africa/Libreville')->startOfDay()->utc();
        $leagues = DB::table('sports_leagues')->where('enabled', true)->whereNotNull('sport_key')
            ->where(fn ($q) => $q->whereNull('odds_checked_at')->orWhere('odds_checked_at', '<', $start))->get()->keyBy('id');
        $groups = DB::table('matches')->whereIn('league_id', $leagues->keys())
            ->where('phase', 'NS')->whereNull('result_at')->where('kickoff_at', '>', now())
            ->where('kickoff_at', '<', $start->copy()->addDay())->orderBy('kickoff_at')->get()->groupBy('league_id');
        // Rotate between competitions, breaking ties by coverage and then kick-off.
        $ordered = $groups->sortBy(fn ($games, $id) => [$leagues[$id]->odds_checked_at ?? '', -$games->count(), $games->first()->kickoff_at, $id]);
        foreach ($ordered as $id => $games) {
            $league = $leagues[$id];
            $events = $this->fetch("sports/{$league->sport_key}/odds", ['regions' => 'eu', 'markets' => 'h2h,totals,spreads', 'oddsFormat' => 'decimal'], true, oddsLeague: $id);
            if ($events === null) {
                break;
            }
            foreach ($games as $match) {
                $books = $this->supplement($events, $match);
                if ($books) {
                    $this->store->quotes($match, $books);
                }
            }
        }
    }

    private function markets(bool $force): void
    {
        $this->dailyMarkets();
        $daily = config('betlab.providers.api_football.daily_quota');
        // On small plans, use the odds budget near kick-off and spread requests over the day.
        $minutes = $force || $daily >= 2000 ? 10080 : ($daily >= 500 ? 1440 : 180);
        $matches = DB::table('matches')->whereNotNull('fixture_id')
            ->whereNotExists(fn ($q) => $q->from('odds_snapshots')->whereColumn('match_id', 'matches.id')
                ->whereColumn('captured_at', 'matches.odds_checked_at')->where('provider', 'like', Fixtures::DAILY_SOURCE.'%'))
            ->whereIn('league_id', DB::table('sports_leagues')->where('enabled', true)->select('id'))
            ->where('phase', 'NS')->whereNull('result_at')->whereBetween('kickoff_at', [now(), now()->addMinutes($minutes)])
            ->when(! $force, fn ($q) => $q->where(fn ($q) => $q->whereNull('odds_checked_at')->orWhere('odds_checked_at', '<=', now()->subMinutes(10))
                ->orWhere(fn ($q) => $q->where('kickoff_at', '<=', now()->addHour())->where('odds_checked_at', '<=', now()->subMinutes(3)))))
            ->orderByRaw('CASE WHEN kickoff_at <= ? THEN 0 ELSE 1 END', [now()->addHour()])
            ->orderBy('odds_checked_at')->orderBy('kickoff_at')->get();
        if (! $matches->count()) {
            return;
        }
        $limit = $force ? 8 : ($daily >= 2000 ? 4 : 1);
        if (! $force && Cache::has('sports.odds.pace')) {
            $limit = 0;
        }
        foreach ($matches as $m) {
            $rows = $m->fixture_id && $limit-- > 0 ? $this->fetch('odds', ['fixture' => $m->fixture_id], reserve: true) : null;
            if ($rows !== null && $daily < 2000) {
                Cache::put('sports.odds.pace', true, (int) ceil(36000 / max(1, $daily * .4)));
            }
            if ($rows === null) {
                continue;
            }
            $books = [];
            foreach ($rows ?? [] as $row) {
                if ($row['fixture']['id'] != $m->fixture_id) {
                    continue;
                }
                foreach ($row['bookmakers'] as $book) {
                    $books[] = ['update' => $row['update'], 'name' => 'API-Football · '.$book['name'], 'bets' => $book['bets']];
                }
            }
            $this->store->quotes($m, $books);
        }
    }

    private function supplement(array $events, object $m): array
    {
        $found = array_filter($events, fn ($e) => (! $m->odds_event_id || $m->odds_event_id === ($e['id'] ?? null)) && gmdate('Y-m-d H:i:s', strtotime($e['commence_time'])) === $m->kickoff_at &&
            Str::slug($e['home_team']) === Str::slug($m->home) && Str::slug($e['away_team']) === Str::slug($m->away));
        if (count($found) !== 1) {
            return [];
        }
        $event = reset($found);
        $books = [];
        foreach ($event['bookmakers'] as $book) {
            foreach ($book['markets'] as $market) {
                $name = ['h2h' => 'Match Winner', 'totals' => 'Goals Over/Under', 'spreads' => 'Asian Handicap'][$market['key']] ?? null;
                if (! $name) {
                    continue;
                }
                $values = [];
                foreach ($market['outcomes'] as $o) {
                    $side = match ($o['name']) {
                        $event['home_team'] => 'Home',$event['away_team'] => 'Away',default => $o['name']
                    };
                    $values[] = ['value' => $side.(isset($o['point']) ? ' '.$o['point'] : ''), 'odd' => $o['price']];
                }
                $books[] = ['name' => Fixtures::DAILY_SOURCE.$book['title'], 'update' => $market['last_update'] ?? $book['last_update'], 'bets' => [['name' => $name, 'values' => $values]]];
            }
        }

        return $books;
    }
}
