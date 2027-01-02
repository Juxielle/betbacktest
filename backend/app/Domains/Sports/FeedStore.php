<?php

declare(strict_types=1);

namespace App\Domains\Sports;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class FeedStore
{
    public function event(array $event, object $league): void
    {
        if (empty($event['id']) || empty($event['home_team']) || empty($event['away_team']) || empty($event['commence_time']) || ($event['sport_key'] ?? null) !== $league->sport_key) {
            return;
        }
        $kick = strtotime($event['commence_time']);
        if (! $kick) {
            return;
        }
        $scores = array_column($event['scores'] ?? [], 'score', 'name');
        $home = $scores[$event['home_team']] ?? null;
        $away = $scores[$event['away_team']] ?? null;
        $valid = ctype_digit((string) $home) && ctype_digit((string) $away);
        $complete = ($event['completed'] ?? false) === true;
        $confirmed = $complete && $valid && in_array($league->id, [39, 61, 78, 135, 140], true);
        $phase = $confirmed ? 'FT' : ($complete ? 'CHECK' : ($valid ? 'LIVE' : 'NS'));
        $this->fixture([
            'fixture' => ['timestamp' => $kick, 'status' => ['short' => $phase]],
            'odds_event_id' => $event['id'],
            'league' => ['id' => $league->id, 'season' => $league->season],
            'teams' => ['home' => ['name' => $event['home_team']], 'away' => ['name' => $event['away_team']]],
            'goals' => $valid ? ['home' => (int) $home, 'away' => (int) $away] : [],
            'score' => ['fulltime' => $confirmed ? ['home' => (int) $home, 'away' => (int) $away] : []],
        ], $league->id);
    }

    public function fixture(array $row, int $league): void
    {
        $f = $row['fixture'] ?? [];
        $event = $row['odds_event_id'] ?? null;
        $id = $f['id'] ?? $event;
        $phase = $f['status']['short'] ?? null;
        $home = $row['teams']['home']['name'] ?? null;
        $away = $row['teams']['away']['name'] ?? null;
        if (! $id || ! $phase || ! $home || ! $away || empty($f['timestamp']) || ($row['league']['id'] ?? null) !== $league) {
            return;
        }
        $kick = gmdate('Y-m-d H:i:s', $f['timestamp']);
        $score = $row['score']['fulltime'] ?? [];
        $void = in_array($phase, ['CANC', 'AWD', 'WO']);
        $final = in_array($phase, ['FT', 'AET', 'PEN']) && isset($score['home'],$score['away']) && $kick <= now()->toDateTimeString();
        DB::transaction(function () use ($event, $id, $phase, $home, $away, $kick, $league, $row, $score, $void, $final) {
            $key = $event ? 'odds_event_id' : 'fixture_id';
            $old = DB::table('matches')->where($key, $id)->lockForUpdate()->first();
            if (! $old) {
                $old = DB::table('matches')->where('league_id', $league)->whereNull($key)->where('kickoff_at', $kick)
                    ->where('home', $home)->where('away', $away)->lockForUpdate()->first();
                if ($old) {
                    DB::table('matches')->where('id', $old->id)->update([$key => $id]);
                }
            }
            if ($event && $old && ($old->fixture_id || $old->result_at || ($phase === 'NS' && in_array($old->phase, ['LIVE', 'CHECK'])))) {
                return;
            }
            $values = ['league_id' => $league, 'season' => $row['league']['season'], 'round_label' => $row['league']['round'] ?? null,
                'home' => $home, 'away' => $away, 'phase' => $phase, 'kickoff_at' => $kick, 'checked_at' => now(),
                'live_home' => $row['goals']['home'] ?? null, 'live_away' => $row['goals']['away'] ?? null];
            if ($phase === 'CHECK') {
                $values['review'] = true;
            }
            if ($final || $void) {
                $values += ['result_at' => now(), 'void' => $void, 'home_score' => $final ? $score['home'] : null, 'away_score' => $final ? $score['away'] : null];
            }
            if (! $old) {
                DB::table('matches')->insert($values + ['uuid' => (string) Str::uuid(), $key => $id, 'data_origin' => 'live_provider']);

                return;
            }
            if ($old->result_at) {
                if ((bool) $old->void !== $void || (! $void && (! $final || $old->home_score != $score['home'] || $old->away_score != $score['away']))) {
                    DB::table('matches')->where('id', $old->id)->update(['review' => true]);
                }

                return;
            }
            if ($old->kickoff_at !== $kick || $phase !== 'NS' || $home !== $old->home || $away !== $old->away) {
                $values['odds_checked_at'] = null;
            }
            DB::table('matches')->where('id', $old->id)->update($values);
        });
    }

    public static function code(string $market, string $value): ?string
    {
        if (preg_match('/^(Over|Under) (\d+(?:\.\d+)?)$/', $value, $m) && $market === 'Goals Over/Under' && fmod(4 * $m[2], 1) == 0) {
            return strtoupper($m[1]).'_'.(str_contains((string) (float) $m[2], '.') ? (string) (float) $m[2] : (int) $m[2].'.0');
        }
        if ($market === 'Asian Handicap' && preg_match('/^(Home|Away) ([+-]?\d+(?:\.\d+)?)$/', $value, $m) && fmod(4 * $m[2], 1) == 0) {
            return 'AH_'.strtoupper($m[1]).'_'.(int) (4 * $m[2]);
        }
        if (in_array($market, ['Exact Score', 'Correct Score']) && preg_match('/^(\d+):(\d+)$/', $value, $m)) {
            return "SCORE_{$m[1]}_{$m[2]}";
        }

        return [
            'Match Winner' => ['Home' => '1', 'Draw' => 'X', 'Away' => '2'],
            'Double Chance' => ['Home/Draw' => '1X', 'Draw/Away' => 'X2', 'Home/Away' => '12'],
            'Both Teams Score' => ['Yes' => 'BTTS', 'No' => 'NO_BTTS'],
            'Draw No Bet' => ['Home' => 'DNB_HOME', 'Away' => 'DNB_AWAY'],
        ][$market][$value] ?? null;
    }

    public function quotes(object $match, array $books): void
    {
        $prices = [];
        foreach ($books as $book) {
            if (empty($book['update']) || empty($book['name'])) {
                continue;
            }
            $time = CarbonImmutable::parse($book['update'])->utc();
            if ($time->isFuture() || $time->lt(now()->subMinutes(config('betlab.odds_staleness_max_minutes', 15)))) {
                continue;
            }
            foreach ($book['bets'] as $market) {
                foreach ($market['values'] as $value) {
                    $code = self::code($market['name'], $value['value']);
                    $odd = $value['odd'] ?? null;
                    if (! $code || ! empty($value['suspended']) || ! is_numeric($odd) || $odd <= 1 || $odd >= 1000000 || $odd <= ($prices[$code]['odds'] ?? 1)) {
                        continue;
                    }
                    $prices[$code] = ['uuid' => (string) Str::uuid(), 'match_id' => $match->id, 'provider' => $book['name'], 'source_at' => $time, 'selection' => $code, 'odds' => $odd];
                }
            }
        }
        $this->publish($match, $prices);
    }

    public function publish(object $match, array $prices, bool $estimated = false): bool
    {
        return DB::transaction(function () use ($match, $prices, $estimated): bool {
            $m = DB::table('matches')->where('id', $match->id)->lockForUpdate()->first();
            $stamp = now()->toDateTimeString();
            if ($m->result_at || $m->review || ($estimated && $m->odds_checked_at !== $match->odds_checked_at)) {
                return false;
            }
            if ($m->phase !== 'NS' || $m->kickoff_at <= $stamp || $m->kickoff_at !== $match->kickoff_at || $m->odds_checked_at === $stamp) {
                return false;
            }
            if ($prices) {
                DB::table('odds_snapshots')->insert(array_values(array_map(fn ($p) => $p + ['captured_at' => $stamp], $prices)));
            }
            DB::table('matches')->where('id', $m->id)->update(['odds_checked_at' => $stamp]);

            return true;
        });
    }
}
