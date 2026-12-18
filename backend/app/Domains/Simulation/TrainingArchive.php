<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Shared\Support\DecimalMath;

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
    public function fixtures(string $competition, string $season): array
    {
        abort_unless(preg_match('/^[A-Za-z0-9_]+$/D', $competition) && preg_match('/^\d{4}(-\d{4})?$/D', $season), 422);
        $rows = $this->read(storage_path("app/private/training/{$competition}_{$season}.json"));

        return array_column($rows, 'fixture');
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
