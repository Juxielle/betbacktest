<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Shared\Support\DecimalMath;
use Illuminate\Support\Facades\Cache;

final class TrainingArchive
{
    /** @var array<string,array<string,mixed>> */
    private array $legs = [];

    public function __construct(private Football $football) {}

    /** @return list<array<string,mixed>> */
    private function read(string $path): array
    {
        abort_unless(app()->environment('local', 'testing') && is_file($path), 404, 'Archive indisponible');

        return json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
    }

    /** @return list<array<string,mixed>> */
    public function competitions(): array
    {
        return $this->read(storage_path('app/private/competitions.json'));
    }

    /** @return list<array<string,mixed>> */
    public function modelHistory(string $before): array
    {
        $history = [];
        foreach ($this->calendar()[$before] ?? [] as $competition => $seasons) {
            foreach ($seasons as $season) {
                $rows = $this->read(storage_path("app/private/training/{$competition}_{$season}.json"));
                foreach ($rows as $row) {
                    $fixture = $row['fixture'];
                    if (substr($fixture['kickoff_at'], 0, 10) >= $before || ! isset($row['score'][0], $row['score'][1])) {
                        continue;
                    }
                    $prices = [];
                    foreach ($fixture['odds'] as $quote) {
                        $key = $quote['selection'];
                        if (in_array($key, ['1', 'X', '2'], true) && $quote['odds'] > ($prices[$key]['odds'] ?? 1)) {
                            $prices[$key] = $quote;
                        }
                    }
                    if (count($prices) === 3) {
                        $history[] = [
                            'id' => $fixture['uuid'], 'home' => $fixture['home'], 'away' => $fixture['away'],
                            'date' => str_replace(' ', 'T', substr($fixture['kickoff_at'], 0, 19)).(strlen($fixture['kickoff_at']) === 10 ? 'T00:00:00Z' : 'Z'),
                            'prices' => $prices, 'score' => $row['score'],
                        ];
                    }
                }
            }
        }
        usort($history, fn (array $a, array $b): int => $a['date'] <=> $b['date']);

        return array_slice($history, -500);
    }

    /** @return list<array<string,mixed>> */
    public function fixtures(string $competition, string $season): array
    {
        abort_unless(preg_match('/^[A-Za-z0-9_]+$/D', $competition) && preg_match('/^\d{4}(-\d{4})?$/D', $season), 422);
        $rows = $this->read(storage_path("app/private/training/{$competition}_{$season}.json"));

        return array_column($rows, 'fixture');
    }

    /** @return array<string,array<string,list<string>>> Date => competition => seasons */
    public function calendar(): array
    {
        $files = [];
        foreach ($this->competitions() as $competition) {
            foreach ($competition['seasons'] as $season) {
                $id = $competition['id'];
                $path = storage_path("app/private/training/{$id}_{$season}.json");
                if (is_file($path)) {
                    $files[$path] = [$id, $season, filemtime($path), filesize($path)];
                }
            }
        }

        return Cache::remember('training:calendar:'.md5(serialize($files)), 86400, function () use ($files): array {
            $calendar = [];
            foreach ($files as $path => [$id, $season]) {
                $dates = [];
                foreach ($this->read($path) as $row) {
                    $dates[substr($row['fixture']['kickoff_at'], 0, 10)] = true;
                }
                foreach (array_keys($dates) as $date) {
                    $calendar[$date][$id][] = $season;
                }
            }
            ksort($calendar);

            return $calendar;
        });
    }

    /** @return list<array{id:string,name:string,matches:list<array<string,mixed>>}> */
    public function onDate(string $date): array
    {
        $names = array_column($this->competitions(), 'name', 'id');
        $groups = [];
        foreach ($this->calendar()[$date] ?? [] as $id => $seasons) {
            $matches = [];
            foreach ($seasons as $season) {
                foreach ($this->fixtures($id, $season) as $fixture) {
                    if (str_starts_with($fixture['kickoff_at'], $date)) {
                        $matches[] = $fixture;
                    }
                }
            }
            usort($matches, fn (array $a, array $b): int => $a['kickoff_at'] <=> $b['kickoff_at']);
            $groups[] = ['id' => $id, 'name' => $names[$id], 'matches' => $matches];
        }

        return $groups;
    }

    /**
     * @param  list<list<string>>  $tickets
     * @param  list<string>  $stakes
     * @return list<array{legs:list<array<string,mixed>>,total_odds:string,payout:string,status:string}>
     */
    public function testTickets(array $tickets, array $stakes): array
    {
        $this->load(array_merge(...$tickets));
        $results = [];
        foreach ($tickets as $index => $ids) {
            $stake = $stakes[$index];
            $legs = $this->resolve($ids);
            $odds = '1';
            $settled = '1';
            foreach ($legs as $leg) {
                $odds = bcmul($odds, $leg['locked_odds'], 4 * count($legs));
                $factor = $this->football->payoutFactor($leg['verdict'], $leg['locked_odds']);
                $settled = bcmul($settled, $factor, 5 * count($legs));
            }
            $odds = DecimalMath::normalize($odds, 4);
            $payout = DecimalMath::mul($stake, DecimalMath::normalize($settled, 4));
            abort_if(DecimalMath::comp($odds, '999999.9999', 4) > 0 || DecimalMath::comp(DecimalMath::mul($stake, $odds), '9999999999999.99') > 0, 422, 'Gain potentiel trop élevé');
            $results[] = [
                'legs' => $legs, 'total_odds' => $odds, 'payout' => $payout,
                'status' => match (DecimalMath::comp($payout, $stake)) {
                    1 => 'won', -1 => 'lost', default => 'refunded',
                },
            ];
        }

        return $results;
    }

    /** @param list<string> $ids */
    public function load(array $ids): void
    {
        $needed = array_fill_keys($ids, true);
        if ($needed) {
            foreach (glob(storage_path('app/private/training/*.json')) ?: [] as $path) {
                foreach ($this->read($path) as $row) {
                    $m = $row['fixture'];
                    foreach ($m['odds'] as $q) {
                        if (! isset($needed[$q['uuid']])) {
                            continue;
                        }
                        unset($needed[$q['uuid']]);
                        $this->legs[$q['uuid']] = [
                            'training' => true, 'match_id' => $m['uuid'], 'label' => $m['home'].' – '.$m['away'],
                            'selection' => $q['selection'], 'provider' => $q['provider'], 'odds_snapshot_id' => $q['uuid'],
                            'locked_odds' => DecimalMath::normalize($q['odds'], 4), 'kickoff_at' => $m['kickoff_at'],
                            'score' => $row['score'],
                        ];
                        if (! $needed) {
                            return;
                        }
                    }
                }
            }
        }
    }

    /**
     * @param  list<string>  $ids
     * @return list<array<string,mixed>>
     */
    public function resolve(array $ids): array
    {
        $locked = [];
        foreach ($ids as $id) {
            $leg = $this->legs[$id] ?? null;
            abort_if(! $leg || isset($locked[$leg['match_id']]), 422, 'Sélection inconnue ou match déjà choisi');
            [$home,$away] = $leg['score'];
            unset($leg['score']);
            $leg['actual_score'] = ['home_score' => $home, 'away_score' => $away];
            $leg['verdict'] = $this->football->verdict($home, $away, $leg['selection']);
            $locked[$leg['match_id']] = $leg;
        }

        return array_values($locked);
    }
}
