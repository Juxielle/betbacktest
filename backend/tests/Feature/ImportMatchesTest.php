<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

final class ImportMatchesTest extends TestCase
{
    use RefreshDatabase;

    public function test_atomic_import_and_conflicts(): void
    {
        $file = tempnam(sys_get_temp_dir(), 'lab');
        try {
            $fixture = ['uuid' => (string) Str::uuid(), 'home' => 'A', 'away' => 'B', 'kickoff_at' => '2024-01-03 14:00:00', 'data_origin' => 'verified_historical', 'odds' => [['selection' => 'X', 'odds' => '2.5900', 'captured_at' => '2024-01-03 13:30:00']], 'result_at' => '2024-01-03 16:00:00', 'home_score' => 1, 'away_score' => 1];
            file_put_contents($file, json_encode([$fixture]));
            for ($i = 0; $i < 2; $i++) {
                $this->artisan('lab:import', ['file' => $file])->assertSuccessful();
            }
            $this->assertDatabaseCount('odds_snapshots', 1);
            $first = array_replace($fixture, ['uuid' => (string) Str::uuid()]);
            $fixture['odds'][0]['odds'] = '1.8';
            file_put_contents($file, json_encode([$first, $fixture]));
            $this->artisan('lab:import', ['file' => $file])->assertFailed();
            $this->assertDatabaseCount('matches', 1);
        } finally {
            unlink($file);
        }
    }
}
