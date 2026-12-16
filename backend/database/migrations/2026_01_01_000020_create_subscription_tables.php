<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->string('slug', 32)->unique();
            $table->string('name', 100);
            $table->text('description')->nullable();
            $table->decimal('price_monthly', 15, 2)->default('0.00');
            $table->decimal('price_yearly', 15, 2)->default('0.00');
            $table->char('currency', 3)->default('EUR');
            $table->unsignedSmallInteger('trial_days')->default(0);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_default')->default(false);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('plan_features', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('plan_id')->constrained('plans')->cascadeOnDelete();
            $table->string('feature_key', 96);
            $table->string('feature_type', 16)->default('boolean');
            $table->string('value', 255);
            $table->string('description', 255)->nullable();
            $table->timestamps();

            $table->unique(['plan_id', 'feature_key'], 'uq_plan_features_plan_key');
            $table->index('feature_key', 'idx_plan_features_key');
        });

        Schema::create('payment_providers', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 32)->unique();
            $table->string('name', 100);
            $table->boolean('is_active')->default(false);
            $table->json('supported_currencies');
            $table->json('config_meta')->nullable();
            $table->timestamps();
        });

        Schema::create('coupons', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('discount_type', 16);
            $table->decimal('discount_value', 15, 2);
            $table->char('currency', 3)->nullable();
            $table->unsignedInteger('max_redemptions')->nullable();
            $table->unsignedInteger('redeemed_count')->default(0);
            $table->timestamp('valid_from')->nullable();
            $table->timestamp('valid_until')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('subscriptions', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('plan_id')->constrained('plans')->restrictOnDelete();
            $table->string('status', 32)->default('active');
            $table->string('billing_cycle', 16)->default('free');
            $table->foreignId('payment_provider_id')->nullable()->constrained('payment_providers')->nullOnDelete();
            $table->string('external_subscription_id', 128)->nullable();
            $table->timestamp('trial_ends_at')->nullable();
            $table->timestamp('current_period_start')->nullable();
            $table->timestamp('current_period_end')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamp('grace_period_ends_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status'], 'idx_subscriptions_user_status');
            $table->index('external_subscription_id', 'idx_subscriptions_ext_id');
        });

        Schema::create('subscription_transactions', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->foreignId('subscription_id')->constrained('subscriptions')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('payment_provider_id')->nullable()->constrained('payment_providers')->nullOnDelete();
            $table->string('external_reference', 128)->nullable();
            $table->decimal('amount', 15, 2);
            $table->char('currency', 3)->default('EUR');
            $table->string('status', 32)->default('pending');
            $table->string('type', 32)->default('initial');
            $table->string('idempotency_key', 128)->unique();
            $table->json('metadata')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status'], 'idx_sub_tx_user_status');
        });

        Schema::create('invoices', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->string('invoice_number', 64)->unique();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('subscription_id')->constrained('subscriptions')->cascadeOnDelete();
            $table->foreignId('transaction_id')->nullable()->constrained('subscription_transactions')->nullOnDelete();
            $table->decimal('subtotal', 15, 2);
            $table->decimal('discount_amount', 15, 2)->default('0.00');
            $table->decimal('tax_amount', 15, 2)->default('0.00');
            $table->decimal('total', 15, 2);
            $table->char('currency', 3)->default('EUR');
            $table->string('status', 32)->default('issued');
            $table->timestamp('issued_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status'], 'idx_invoices_user_status');
        });

        Schema::create('payment_webhooks', function (Blueprint $table): void {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->string('provider_code', 32);
            $table->string('external_event_id', 128);
            $table->string('event_type', 64);
            $table->boolean('signature_valid')->default(false);
            $table->json('payload');
            $table->string('status', 32)->default('received');
            $table->text('error_message')->nullable();
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();

            $table->unique(['provider_code', 'external_event_id'], 'uq_payment_webhooks_provider_event');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_webhooks');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('subscription_transactions');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('coupons');
        Schema::dropIfExists('payment_providers');
        Schema::dropIfExists('plan_features');
        Schema::dropIfExists('plans');
    }
};
