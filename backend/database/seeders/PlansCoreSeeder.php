<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\Subscription\Models\Coupon;
use App\Domains\Subscription\Models\PaymentProvider;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Models\PlanFeature;
use Illuminate\Database\Seeder;

class PlansCoreSeeder extends Seeder
{
    public function run(): void
    {
        $plans = [
            [
                'slug' => 'free',
                'name' => 'Gratuit',
                'description' => 'Découverte de BETLAB avec capital virtuel limité, simulations de base et statistiques essentielles.',
                'price_monthly' => '0.00',
                'price_yearly' => '0.00',
                'currency' => 'EUR',
                'trial_days' => 0,
                'is_active' => true,
                'is_default' => true,
                'sort_order' => 1,
                'features' => [
                    ['key' => 'max_portfolios', 'type' => 'integer', 'value' => '1', 'desc' => 'Nombre maximal de portefeuilles virtuels'],
                    ['key' => 'max_monthly_simulations', 'type' => 'integer', 'value' => '30', 'desc' => 'Nombre maximal de tickets simulés par mois'],
                    ['key' => 'combined_tickets_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Accès aux tickets combinés'],
                    ['key' => 'backtesting_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Accès au moteur de backtesting historique'],
                    ['key' => 'max_strategies', 'type' => 'integer', 'value' => '1', 'desc' => 'Nombre maximal de stratégies enregistrées'],
                    ['key' => 'max_monthly_backtests', 'type' => 'integer', 'value' => '0', 'desc' => 'Backtests mensuels autorisés'],
                    ['key' => 'max_backtest_matches', 'type' => 'integer', 'value' => '0', 'desc' => 'Matchs max par exécution de backtest'],
                    ['key' => 'strategy_comparison_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Comparateur multi-stratégies'],
                    ['key' => 'advanced_analytics_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Statistiques avancées (drawdown, tranches, walk-forward)'],
                    ['key' => 'export_reports_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Exportation CSV/JSON des rapports'],
                    ['key' => 'walk_forward_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Validation Walk-Forward'],
                    ['key' => 'priority_experimental_access', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Accès prioritaire aux fonctionnalités expérimentales'],
                ],
            ],
            [
                'slug' => 'starter',
                'name' => 'Starter',
                'description' => 'Simulations étendues, tickets combinés, historique complet et portefeuilles multiples.',
                'price_monthly' => '4.99',
                'price_yearly' => '49.90',
                'currency' => 'EUR',
                'trial_days' => 7,
                'is_active' => true,
                'is_default' => false,
                'sort_order' => 2,
                'features' => [
                    ['key' => 'max_portfolios', 'type' => 'integer', 'value' => '3', 'desc' => 'Nombre maximal de portefeuilles virtuels'],
                    ['key' => 'max_monthly_simulations', 'type' => 'integer', 'value' => '300', 'desc' => 'Nombre maximal de tickets simulés par mois'],
                    ['key' => 'combined_tickets_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Accès aux tickets combinés'],
                    ['key' => 'backtesting_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Accès au moteur de backtesting historique'],
                    ['key' => 'max_strategies', 'type' => 'integer', 'value' => '3', 'desc' => 'Nombre maximal de stratégies enregistrées'],
                    ['key' => 'max_monthly_backtests', 'type' => 'integer', 'value' => '0', 'desc' => 'Backtests mensuels autorisés'],
                    ['key' => 'max_backtest_matches', 'type' => 'integer', 'value' => '0', 'desc' => 'Matchs max par exécution de backtest'],
                    ['key' => 'strategy_comparison_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Comparateur multi-stratégies'],
                    ['key' => 'advanced_analytics_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Statistiques avancées'],
                    ['key' => 'export_reports_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Exportation des rapports'],
                    ['key' => 'walk_forward_enabled', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Validation Walk-Forward'],
                    ['key' => 'priority_experimental_access', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Accès prioritaire expérimental'],
                ],
            ],
            [
                'slug' => 'pro',
                'name' => 'Pro',
                'description' => 'Backtesting historique anti-biais, stratégies personnalisées, comparateur et exports.',
                'price_monthly' => '9.99',
                'price_yearly' => '99.90',
                'currency' => 'EUR',
                'trial_days' => 7,
                'is_active' => true,
                'is_default' => false,
                'sort_order' => 3,
                'features' => [
                    ['key' => 'max_portfolios', 'type' => 'integer', 'value' => '10', 'desc' => 'Nombre maximal de portefeuilles virtuels'],
                    ['key' => 'max_monthly_simulations', 'type' => 'integer', 'value' => '2000', 'desc' => 'Nombre maximal de tickets simulés par mois'],
                    ['key' => 'combined_tickets_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Accès aux tickets combinés'],
                    ['key' => 'backtesting_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Accès au moteur de backtesting historique'],
                    ['key' => 'max_strategies', 'type' => 'integer', 'value' => '15', 'desc' => 'Nombre maximal de stratégies enregistrées'],
                    ['key' => 'max_monthly_backtests', 'type' => 'integer', 'value' => '50', 'desc' => 'Backtests mensuels autorisés'],
                    ['key' => 'max_backtest_matches', 'type' => 'integer', 'value' => '5000', 'desc' => 'Matchs max par exécution de backtest'],
                    ['key' => 'strategy_comparison_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Comparateur multi-stratégies'],
                    ['key' => 'advanced_analytics_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Statistiques avancées'],
                    ['key' => 'export_reports_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Exportation des rapports'],
                    ['key' => 'walk_forward_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Validation Walk-Forward'],
                    ['key' => 'priority_experimental_access', 'type' => 'boolean', 'value' => 'false', 'desc' => 'Accès prioritaire expérimental'],
                ],
            ],
            [
                'slug' => 'premium',
                'name' => 'Premium',
                'description' => 'Capacités quantitatives étendues, backtests volumineux, optimisation multi-stratégies et accès prioritaire.',
                'price_monthly' => '19.99',
                'price_yearly' => '199.90',
                'currency' => 'EUR',
                'trial_days' => 14,
                'is_active' => true,
                'is_default' => false,
                'sort_order' => 4,
                'features' => [
                    ['key' => 'max_portfolios', 'type' => 'integer', 'value' => '50', 'desc' => 'Nombre maximal de portefeuilles virtuels'],
                    ['key' => 'max_monthly_simulations', 'type' => 'integer', 'value' => '10000', 'desc' => 'Nombre maximal de tickets simulés par mois'],
                    ['key' => 'combined_tickets_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Accès aux tickets combinés'],
                    ['key' => 'backtesting_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Accès au moteur de backtesting historique'],
                    ['key' => 'max_strategies', 'type' => 'integer', 'value' => '100', 'desc' => 'Nombre maximal de stratégies enregistrées'],
                    ['key' => 'max_monthly_backtests', 'type' => 'integer', 'value' => '500', 'desc' => 'Backtests mensuels autorisés'],
                    ['key' => 'max_backtest_matches', 'type' => 'integer', 'value' => '50000', 'desc' => 'Matchs max par exécution de backtest'],
                    ['key' => 'strategy_comparison_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Comparateur multi-stratégies'],
                    ['key' => 'advanced_analytics_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Statistiques avancées'],
                    ['key' => 'export_reports_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Exportation des rapports'],
                    ['key' => 'walk_forward_enabled', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Validation Walk-Forward'],
                    ['key' => 'priority_experimental_access', 'type' => 'boolean', 'value' => 'true', 'desc' => 'Accès prioritaire expérimental'],
                ],
            ],
        ];

        foreach ($plans as $planData) {
            $features = $planData['features'];
            unset($planData['features']);

            $plan = Plan::query()->updateOrCreate(
                ['slug' => $planData['slug']],
                $planData,
            );

            foreach ($features as $feature) {
                PlanFeature::query()->updateOrCreate(
                    [
                        'plan_id' => $plan->id,
                        'feature_key' => $feature['key'],
                    ],
                    [
                        'feature_type' => $feature['type'],
                        'value' => $feature['value'],
                        'description' => $feature['desc'],
                    ],
                );
            }
        }

        PaymentProvider::query()->updateOrCreate(
            ['code' => 'sandbox'],
            [
                'name' => 'BETLAB Sandbox Gateway (Dev/Test)',
                'is_active' => ! app()->isProduction(),
                'supported_currencies' => ['EUR', 'XAF', 'USD'],
                'config_meta' => ['mode' => 'sandbox'],
            ],
        );

        PaymentProvider::query()->updateOrCreate(
            ['code' => 'stripe'],
            [
                'name' => 'Stripe (International)',
                'is_active' => false,
                'supported_currencies' => ['EUR', 'USD'],
                'config_meta' => ['requires_env_secret' => true],
            ],
        );

        PaymentProvider::query()->updateOrCreate(
            ['code' => 'cinetpay'],
            [
                'name' => 'CinetPay / Mobile Money (CEMAC / Gabon XAF)',
                'is_active' => false,
                'supported_currencies' => ['XAF'],
                'config_meta' => ['requires_env_secret' => true],
            ],
        );

        if (! app()->isProduction()) {
            Coupon::query()->updateOrCreate(
                ['code' => 'WELCOME20'],
                [
                    'discount_type' => 'percentage',
                    'discount_value' => '20.00',
                    'currency' => null,
                    'max_redemptions' => 1000,
                    'is_active' => true,
                ],
            );
        }
    }
}
