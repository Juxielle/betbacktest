<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('matches', fn (Blueprint $t) => $t->string('odds_event_id', 64)->nullable()->unique());
    }

    public function down(): void
    {
        Schema::table('matches', fn (Blueprint $t) => $t->dropColumn('odds_event_id'));
    }
};
