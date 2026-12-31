<?php

declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sports_leagues', function (Blueprint $t) {
            $t->unsignedInteger('id')->primary();
            $t->string('name');
            $t->string('sport_key')->nullable();
            $t->boolean('enabled')->default(true);
            $t->integer('season')->nullable();
            $t->timestamp('synced_at')->nullable();
            $t->timestamp('odds_checked_at')->nullable();
        });
        foreach ([
            2 => ['Ligue des champions', 'soccer_uefa_champs_league'],
            39 => ['Premier League', 'soccer_epl'], 140 => ['Liga', 'soccer_spain_la_liga'],
            78 => ['Bundesliga', 'soccer_germany_bundesliga'], 135 => ['Serie A', 'soccer_italy_serie_a'],
            61 => ['Ligue 1', 'soccer_france_ligue_one'], 3 => ['Ligue Europa', 'soccer_uefa_europa_league'],
            1 => ['Coupe du monde', 'soccer_fifa_world_cup'], 6 => ['CAN', null], 4 => ['Euro', null],
        ] as $id => [$name,$key]) {
            DB::table('sports_leagues')->insert(['id' => $id, 'name' => $name, 'sport_key' => $key, 'enabled' => ! in_array($id, [3, 1, 6, 4])]);
        }
        Schema::table('matches', function (Blueprint $t) {
            $t->unsignedBigInteger('fixture_id')->nullable()->unique();
            $t->unsignedInteger('league_id')->nullable()->index();
            $t->integer('season')->nullable();
            $t->string('round_label')->nullable();
            $t->string('phase', 12)->nullable();
            $t->dateTime('checked_at')->nullable();
            $t->dateTime('odds_checked_at')->nullable();
            $t->unsignedSmallInteger('live_home')->nullable();
            $t->unsignedSmallInteger('live_away')->nullable();
            $t->boolean('review')->default(false);
        });
        Schema::table('odds_snapshots', function (Blueprint $t) {
            $t->string('provider')->nullable();
            $t->dateTime('source_at')->nullable();
        });
        Schema::create('sports_usage', function (Blueprint $t) {
            $t->string('period')->primary();
            $t->integer('used')->default(0);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sports_usage');
        Schema::table('odds_snapshots', fn (Blueprint $t) => $t->dropColumn(['provider', 'source_at']));
        Schema::table('matches', fn (Blueprint $t) => $t->dropColumn(['fixture_id', 'league_id', 'season', 'round_label', 'phase', 'checked_at', 'odds_checked_at', 'live_home', 'live_away', 'review']));
        Schema::dropIfExists('sports_leagues');
    }
};
