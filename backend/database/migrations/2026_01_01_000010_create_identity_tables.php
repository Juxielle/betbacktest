<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->char('uuid', 36)->unique()->after('id');
            $table->string('status', 32)->default('active')->after('password');
            $table->string('locale', 8)->default('fr')->after('status');
            $table->string('timezone', 64)->default('UTC')->after('locale');
            $table->timestamp('last_login_at')->nullable()->after('remember_token');
            $table->softDeletes();

            $table->index('status', 'idx_users_status');
        });

        Schema::create('user_profiles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->string('first_name', 100)->nullable();
            $table->string('last_name', 100)->nullable();
            $table->string('display_name', 100)->nullable();
            $table->char('country_code', 2)->nullable();
            $table->text('bio')->nullable();
            $table->string('avatar_url', 500)->nullable();
            $table->string('experience_level', 32)->default('beginner');
            $table->timestamp('accepted_terms_at')->nullable();
            $table->timestamp('accepted_virtual_disclaimer_at')->nullable();
            $table->timestamps();
        });

        Schema::create('user_preferences', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->string('locale', 8)->default('fr');
            $table->string('timezone', 64)->default('UTC');
            $table->char('display_currency', 3)->default('EUR');
            $table->string('odds_format', 16)->default('decimal');
            $table->string('default_staking_method', 32)->default('fixed');
            $table->json('notification_channels')->nullable();
            $table->boolean('notifications_email')->default(true);
            $table->boolean('notifications_push')->default(true);
            $table->boolean('notifications_in_app')->default(true);
            $table->string('quiet_hours_start', 5)->nullable();
            $table->string('quiet_hours_end', 5)->nullable();
            $table->timestamps();
        });

        Schema::create('user_devices', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('device_uuid', 100);
            $table->string('device_name', 120)->nullable();
            $table->string('platform', 32)->default('web');
            $table->string('app_version', 32)->nullable();
            $table->string('push_token', 512)->nullable();
            $table->unsignedBigInteger('personal_access_token_id')->nullable()->index();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'device_uuid'], 'uq_user_devices_user_device');
            $table->index(['user_id', 'revoked_at'], 'idx_user_devices_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_devices');
        Schema::dropIfExists('user_preferences');
        Schema::dropIfExists('user_profiles');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropIndex('idx_users_status');
            $table->dropSoftDeletes();
            $table->dropColumn(['uuid', 'status', 'locale', 'timezone', 'last_login_at']);
        });
    }
};
