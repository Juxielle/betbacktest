<?php

declare(strict_types=1);

namespace App\Domains\Sports;

use App\Domains\Simulation\Fixtures;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class VirtualOdds
{
    private const ARCHIVES = [2 => 'Champions_League', 3 => 'Europa_League', 39 => 'Premier_League', 61 => 'Ligue_1', 78 => 'Bundesliga', 135 => 'Serie_A', 140 => 'La_Liga'];

    public function __construct(private FeedStore $store) {}

    public function fill(): int
    {
        $games = DB::table('matches')->where('data_origin', 'live_provider')->where('phase', 'NS')
            ->whereNull('result_at')->where('review', false)->where('kickoff_at', '>', now())
            ->whereIn('league_id', DB::table('sports_leagues')->where('enabled', true)->select('id'))
            ->whereNotExists(fn ($q) => $q->from('odds_snapshots')->whereColumn('match_id', 'matches.id')
                ->whereColumn('captured_at', 'matches.odds_checked_at')
                ->where(fn ($p) => $p->where('provider', Fixtures::ESTIMATE)->orWhere('provider', 'like', Fixtures::DAILY_SOURCE.'%')
                    ->orWhere('source_at', '>=', now()->subMinutes(config('betlab.odds_staleness_max_minutes', 15)))))
            ->orderBy('kickoff_at')->limit(500)->get();

        $added = 0;
        foreach ($games->groupBy('league_id') as $league => $fixtures) {
            $stats = $this->history($league);
            foreach ($fixtures as $game) {
                $home = $this->strength($stats, $game->home);
                $away = $this->strength($stats, $game->away);
                $h = max(.35, min(3.5, $stats['home'] * $home[0] * $away[1]));
                $a = max(.35, min(3.5, $stats['away'] * $away[0] * $home[1]));
                $prices = [];
                foreach ($this->markets($h, $a) as $code => $probability) {
                    $prices[] = ['uuid' => (string) Str::uuid(), 'match_id' => $game->id, 'provider' => Fixtures::ESTIMATE,
                        'source_at' => now(), 'selection' => (string) $code, 'odds' => max(1.01, round(1 / (1.05 * $probability), 2))];
                }
                if ($this->store->publish($game, $prices, true)) {
                    $added++;
                }
            }
        }

        return $added;
    }

    private function team(string $name): string
    {
        $key = trim(preg_replace('/\b(fc|afc|cf|rc|ud|rcd|ca|sc|vfl|vfb|sv|fsv|tsg|losc|ac|as|ogc|aj|sco|de|04|1|1899|1910|1846)\b/', ' ', Str::lower(Str::ascii($name))));

        return match (Str::slug($key)) {
            'brighton-and-hove-albion','brighton-hove-albion' => 'brighton','wolverhampton-wanderers' => 'wolves','tottenham-hotspur' => 'tottenham',
            'west-ham-united' => 'west-ham','olympique-de-marseille','olympique-marseille' => 'marseille','olympique-lyonnais' => 'lyon',
            'stade-rennais' => 'rennes','stade-brestois-29' => 'brest','strasbourg-alsace' => 'strasbourg',
            'bayern-munchen' => 'bayern-munich','koln' => 'cologne','athletic-club' => 'athletic-bilbao',
            'atalanta-bc'=>'atalanta','deportivo-alaves'=>'alaves','inter-milan' => 'inter','hellas-verona' => 'verona',default => Str::slug($key)
        };
    }

    private function history(int $league): array
    {
        $games = [];
        $record = function (string $date, string $home, string $away, int $h, int $a) use (&$games) {
            $x = $this->team($home);
            $y = $this->team($away);
            $games[substr($date, 0, 10)."|$x|$y"] = [$x, $y, $h, $a];
        };
        if (isset(self::ARCHIVES[$league])) {
            $files = glob(storage_path('app/private/training/'.self::ARCHIVES[$league].'_????-????.json')) ?: [];
            foreach (array_slice($files, -2) as $file) {
                foreach (json_decode(file_get_contents($file), true) ?? [] as $row) {
                    $g = $row['fixture'];
                    if (substr($g['kickoff_at'], 0, 10) < today()->toDateString() && isset($row['score'][0],$row['score'][1])) {
                        $record($g['kickoff_at'], $g['home'], $g['away'], (int) $row['score'][0], (int) $row['score'][1]);
                    }
                }
            }
        }
        foreach (DB::table('matches')->where('league_id', $league)->where('result_at', '<=', now())->where('kickoff_at', '<', now())
            ->where('void', false)->where('review', false)->whereNotNull('home_score')->whereNotNull('away_score')->get() as $g) {
            $record($g->kickoff_at, $g->home, $g->away, $g->home_score, $g->away_score);
        }
        ksort($games);
        $stats = ['teams' => [], 'home' => 30, 'away' => 24];
        foreach ($games as [$x,$y,$h,$a]) {
            $stats['teams'][$x][] = [$h, $a];
            $stats['teams'][$y][] = [$a, $h];
            $stats['home'] += $h;
            $stats['away'] += $a;
        }
        foreach (['home', 'away'] as $side) {
            $stats[$side] /= count($games) + 20;
        }

        return $stats;
    }

    // Shrink small samples toward average attack and defence.
    private function strength(array $stats, string $name): array
    {
        $games = array_slice($stats['teams'][$this->team($name)] ?? [], -20);
        $mean = ($stats['home'] + $stats['away']) / 2;

        return array_map(fn ($side) => (array_sum(array_column($games, $side)) + 8 * $mean) / ((count($games) + 8) * $mean), [0, 1]);
    }

    private function markets(float $home, float $away): array
    {
        $p = ['1' => 0, 'X' => 0, '2' => 0, 'BTTS' => 0, 'SCORE_1_1' => 0, 'OVER_1.5' => 0, 'OVER_2.5' => 0, 'OVER_3.5' => 0];
        // Independent Poisson goal counts for both sides.
        for ($i = 0,$x = exp(-$home); $i <= 20; $x *= $home / ++$i) {
            for ($j = 0,$y = exp(-$away); $j <= 20; $y *= $away / ++$j) {
                $mass = $x * $y;
                $p[$i === $j ? 'X' : ($i > $j ? '1' : '2')] += $mass;
                if ($i && $j) {
                    $p['BTTS'] += $mass;
                }
                if ($i === 1 && $j === 1) {
                    $p['SCORE_1_1'] += $mass;
                }
                foreach ([1.5, 2.5, 3.5] as $line) {
                    if ($i + $j > $line) {
                        $p['OVER_'.$line] += $mass;
                    }
                }
            }
        }
        foreach ([1.5, 2.5, 3.5] as $line) {
            $p['UNDER_'.$line] = 1 - $p['OVER_'.$line];
        }

        return $p + ['1X' => 1 - $p[2], '12' => 1 - $p['X'], 'X2' => 1 - $p[1], 'NO_BTTS' => 1 - $p['BTTS'],
            'DNB_HOME' => $p[1] / (1 - $p['X']), 'DNB_AWAY' => $p[2] / (1 - $p['X']),
            'AH_HOME_2' => 1 - $p[2], 'AH_AWAY_-2' => $p[2], 'AH_HOME_-2' => $p[1], 'AH_AWAY_2' => 1 - $p[1]];
    }
}
