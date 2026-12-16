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
        Schema::create('matches', function (Blueprint $t) {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->string('home');
            $t->string('away');
            $t->dateTime('kickoff_at')->index();
            $t->string('data_origin');
            $t->dateTime('result_at')->nullable();
            $t->unsignedSmallInteger('home_score')->nullable();
            $t->unsignedSmallInteger('away_score')->nullable();
            $t->boolean('void')->default(false);
        });
        Schema::create('odds_snapshots', function (Blueprint $t) {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->foreignId('match_id')->constrained('matches');
            $t->string('selection', 32);
            $t->decimal('odds', 10, 4);
            $t->dateTime('captured_at');
            $t->unique(['match_id', 'selection', 'captured_at']);
        });
        Schema::create('portfolios', function (Blueprint $t) {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->foreignId('user_id')->constrained();
            $t->string('name');
            $t->string('currency', 3);
            $t->decimal('initial_capital', 15, 2);
            $t->decimal('available_balance', 15, 2)->default(0);
        });
        Schema::create('tickets', function (Blueprint $t) {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->foreignId('user_id')->constrained();
            $t->foreignId('portfolio_id')->constrained();
            $t->string('status')->index();
            $t->decimal('stake', 15, 2);
            $t->decimal('total_odds', 10, 4)->nullable();
            $t->json('selections');
            $t->uuid('validation_key')->nullable();
            $t->unique(['user_id', 'validation_key']);
            $t->dateTime('validated_at')->nullable();
            $t->timestamps();
            $t->index(['user_id', 'validated_at']);
        });
        Schema::create('portfolio_transactions', function (Blueprint $t) {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->foreignId('portfolio_id')->constrained();
            $t->foreignId('ticket_id')->nullable()->constrained();
            $t->enum('type', ['initial_capital', 'stake_lock', 'stake_release', 'virtual_win', 'virtual_loss', 'virtual_refund', 'admin_adjustment']);
            $t->decimal('amount', 15, 2);
            $t->decimal('balance_after', 15, 2);
            $t->dateTime('created_at');
            $t->unique(['ticket_id', 'type']);
        });
        Schema::create('ticket_settlements', function (Blueprint $t) {
            $t->id();
            $t->foreignId('ticket_id')->constrained();
            $t->unsignedInteger('version');
            $t->unique(['ticket_id', 'version']);
            $t->string('status');
            $t->decimal('payout', 15, 2);
            $t->dateTime('created_at');
        });
        Schema::create('strategies', function (Blueprint $t) {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->foreignId('user_id')->constrained();
            $t->string('name');
            $t->json('rules');
            $t->dateTime('created_at');
        });
        Schema::create('backtests', function (Blueprint $t) {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->foreignId('user_id')->constrained();
            $t->foreignId('strategy_id')->constrained();
            $t->uuid('request_key');
            $t->unique(['user_id', 'request_key']);
            $t->string('status');
            $t->json('parameters');
            $t->longText('report')->nullable();
            $t->timestamps();
            $t->index(['user_id', 'created_at']);
        });
        if (DB::getDriverName() === 'mysql') {
            foreach (['portfolio_transactions', 'ticket_settlements', 'odds_snapshots'] as $table) {
                foreach (['UPDATE', 'DELETE'] as $action) {
                    DB::unprepared("CREATE TRIGGER immutable_{$table}_{$action} BEFORE {$action} ON {$table} FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Immutable entry'");
                }
            }
        }
    }

    public function down(): void
    {
        foreach (['backtests', 'strategies', 'ticket_settlements', 'portfolio_transactions', 'tickets', 'portfolios', 'odds_snapshots', 'matches'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
