<?php

declare(strict_types=1);

return [
    /*
    |--------------------------------------------------------------------------
    | Centralized Brand & Non-Gambling Positioning
    |--------------------------------------------------------------------------
    */
    'app_name' => env('BETLAB_APP_NAME', 'BETLAB'),
    'tagline' => env('BETLAB_TAGLINE', 'Sports Betting Backtesting & Virtual Simulation Platform'),

    'virtual_only' => true,
    'real_money_enabled' => false,
    'disclaimer_required' => (bool) env('BETLAB_DISCLAIMER_ENABLED', true),

    /*
    |--------------------------------------------------------------------------
    | Localization & Display Currencies (No implicit FX conversion)
    |--------------------------------------------------------------------------
    */
    'default_locale' => env('BETLAB_DEFAULT_LOCALE', 'fr'),
    'supported_locales' => ['fr', 'en'],

    'default_currency' => env('BETLAB_DEFAULT_CURRENCY', 'EUR'),
    'supported_currencies' => ['EUR', 'XAF', 'USD'],

    /*
    |--------------------------------------------------------------------------
    | Virtual Bankroll & Simulation Defaults
    |--------------------------------------------------------------------------
    */
    'default_initial_virtual_capital' => env('BETLAB_DEFAULT_INITIAL_CAPITAL', '1000.00'),
    'max_selections_per_ticket' => (int) env('BETLAB_MAX_SELECTIONS_PER_TICKET', 20),
    'odds_staleness_max_minutes' => (int) env('BETLAB_ODDS_STALENESS_MAX_MINUTES', 15),

    /*
    |--------------------------------------------------------------------------
    | Backtesting & Anti-Bias Guards
    |--------------------------------------------------------------------------
    */
    'backtesting' => [
        'min_sample_size_warning' => (int) env('BETLAB_BACKTEST_MIN_SAMPLE_WARNING', 30),
        'allow_synthetic_in_production' => false,
        'queue' => env('BETLAB_BACKTEST_QUEUE', 'backtests'),
    ],

    /*
    |--------------------------------------------------------------------------
    | SaaS Subscription Payments (Strictly software access — zero gambling)
    |--------------------------------------------------------------------------
    */
    'payments' => [
        'sandbox_webhook_secret' => env('SANDBOX_WEBHOOK_SECRET', 'betlab_sandbox_webhook_secret'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Data Providers & External Integrations
    |--------------------------------------------------------------------------
    */
    'providers' => [
        'api_football' => [
            'base_url' => env('API_FOOTBALL_BASE_URL', 'https://v3.football.api-sports.io'),
            'api_key' => env('API_FOOTBALL_KEY'),
            'daily_quota' => (int) env('API_FOOTBALL_DAILY_QUOTA', 100),
            'timeout_seconds' => (int) env('API_FOOTBALL_TIMEOUT', 15),
        ],
        'the_odds_api' => [
            'base_url' => env('THE_ODDS_API_BASE_URL', 'https://api.the-odds-api.com/v4'),
            'api_key' => env('THE_ODDS_API_KEY'),
            'daily_quota' => (int) env('THE_ODDS_API_DAILY_QUOTA', 16),
            'monthly_quota' => (int) env('THE_ODDS_API_MONTHLY_QUOTA', 500),
            'timeout_seconds' => (int) env('THE_ODDS_API_TIMEOUT', 15),
        ],
    ],

    'payments' => [
        'sandbox_webhook_secret' => env('SANDBOX_WEBHOOK_SECRET', 'betlab_sandbox_webhook_secret'),
    ],
];
