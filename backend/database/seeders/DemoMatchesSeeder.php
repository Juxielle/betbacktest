<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Simulation\Football;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class DemoMatchesSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new \LogicException('Local only');
        }
        $teams = ['Libreville', 'Port-Gentil', 'Oyem', 'Franceville', 'Moanda', 'Lambaréné', 'Mouila', 'Bitam'];
        DB::transaction(function () use ($teams): void {
            for ($i = -90; $i <= 6; $i++) {
                if (! $i) {
                    continue;
                }
                $kick = $i < 0 ? now()->startOfDay()->addDays($i)->addHours(16) : now()->startOfHour()->addHours(2 * $i);
                if (DB::table('matches')->where('data_origin', 'synthetic_dev')->where('kickoff_at', $kick)->exists()) {
                    continue;
                }
                $id = DB::table('matches')->insertGetId(['uuid' => Str::uuid(), 'home' => $teams[abs($i) % 8], 'away' => $teams[(abs($i) + 3) % 8], 'kickoff_at' => $kick, 'data_origin' => 'synthetic_dev', 'result_at' => $i < 0 ? $kick->copy()->addHours(2) : null, 'home_score' => $i < 0 ? abs($i) % 4 : null, 'away_score' => $i < 0 ? abs($i * 7) % 3 : null, 'void' => $i < 0 && $i % 17 === 0]);
                foreach (Football::PRICES as $pick => $price) {
                    DB::table('odds_snapshots')->insert(['uuid' => Str::uuid(), 'match_id' => $id, 'selection' => (string) $pick, 'odds' => bcadd($price, '0.0'.(abs($i) % 9), 4), 'captured_at' => $kick->copy()->subDay()]);
                }
            }
        });
    }
}
