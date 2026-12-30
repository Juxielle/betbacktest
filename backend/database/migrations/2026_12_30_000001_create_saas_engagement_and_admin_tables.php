<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('strategy_comparisons', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('name', 120);
            $table->json('strategy_uuids');
            $table->json('parameters');
            $table->longText('result_snapshot');
            $table->timestamps();

            $table->index(['user_id', 'created_at'], 'idx_strategy_comp_user_created');
        });

        Schema::create('challenges', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->string('slug', 80)->unique();
            $table->string('title', 140);
            $table->text('description');
            $table->string('period_type', 24)->default('weekly'); // weekly | monthly
            $table->decimal('initial_capital', 15, 2)->default('1000.00');
            $table->char('currency', 3)->default('EUR');
            $table->unsignedInteger('min_decided_bets')->default(5);
            $table->timestamp('starts_at');
            $table->timestamp('ends_at');
            $table->string('status', 24)->default('active'); // upcoming | active | completed
            $table->json('rules_json')->nullable();
            $table->timestamps();

            $table->index(['status', 'starts_at', 'ends_at'], 'idx_challenges_status_dates');
        });

        Schema::create('challenge_entries', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->foreignId('challenge_id')->constrained('challenges')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portfolio_id')->nullable()->constrained('portfolios')->nullOnDelete();
            $table->timestamp('joined_at')->useCurrent();
            $table->timestamps();

            $table->unique(['challenge_id', 'user_id'], 'uq_challenge_entries_challenge_user');
        });

        Schema::create('badges', function (Blueprint $table): void {
            $table->id();
            $table->string('slug', 64)->unique();
            $table->string('name', 100);
            $table->string('description', 255);
            $table->string('icon', 48)->default('award');
            $table->unsignedInteger('xp_reward')->default(50);
            $table->timestamps();
        });

        Schema::create('user_badges', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('badge_id')->constrained('badges')->cascadeOnDelete();
            $table->timestamp('awarded_at')->useCurrent();

            $table->primary(['user_id', 'badge_id']);
        });

        Schema::create('learning_objectives', function (Blueprint $table): void {
            $table->id();
            $table->string('slug', 64)->unique();
            $table->string('title', 140);
            $table->text('description');
            $table->unsignedInteger('xp_reward')->default(25);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('user_learning_progress', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('learning_objective_id')->constrained('learning_objectives')->cascadeOnDelete();
            $table->timestamp('completed_at')->useCurrent();

            $table->primary(['user_id', 'learning_objective_id'], 'pk_user_learning_progress');
        });

        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 96);
            $table->string('target_type', 64);
            $table->string('target_id', 64)->nullable();
            $table->text('reason')->nullable();
            $table->json('before_state')->nullable();
            $table->json('after_state')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['action', 'created_at'], 'idx_audit_logs_action_created');
            $table->index(['target_type', 'target_id'], 'idx_audit_logs_target');
        });

        Schema::create('system_settings', function (Blueprint $table): void {
            $table->id();
            $table->string('key', 96)->unique();
            $table->text('value')->nullable();
            $table->string('value_type', 24)->default('string'); // string | integer | boolean | decimal | json
            $table->boolean('is_public')->default(false);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        if (! Schema::hasTable('notifications')) {
            Schema::create('notifications', function (Blueprint $table): void {
                $table->uuid('id')->primary();
                $table->string('type');
                $table->morphs('notifiable');
                $table->text('data');
                $table->timestamp('read_at')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('system_settings');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('user_learning_progress');
        Schema::dropIfExists('learning_objectives');
        Schema::dropIfExists('user_badges');
        Schema::dropIfExists('badges');
        Schema::dropIfExists('challenge_entries');
        Schema::dropIfExists('challenges');
        Schema::dropIfExists('strategy_comparisons');
    }
};
