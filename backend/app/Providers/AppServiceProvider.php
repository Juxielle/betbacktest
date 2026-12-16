<?php

declare(strict_types=1);

namespace App\Providers;

use Illuminate\Foundation\DevCommands;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if ($this->app->runningInConsole() && $this->app->environment('local')) {
            DevCommands::register('npm --prefix ../web run dev', 'vite');
            DevCommands::artisan('queue:listen --queue=critical-settlement,backtests,data-ingestion,notifications,default --tries=2 --timeout=80', 'queue');
            DevCommands::artisan('schedule:work', 'scheduler');
        }
    }
}
