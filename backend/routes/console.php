<?php

declare(strict_types=1);

use App\Domains\Simulation\TicketService;
use App\Domains\Sports\SportsSync;
use App\Domains\Sports\VirtualOdds;
use App\Shared\Support\DecimalMath;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Artisan::command('sports:sync {--force}', function (SportsSync $sync, VirtualOdds $odds): void {
    $this->info($sync->run((bool) $this->option('force')));
    $this->info($odds->fill().' rencontres complétées avec des estimations.');
});
Schedule::command('sports:sync')->everyMinute()->withoutOverlapping(10)->runInBackground();

Artisan::command('lab:settle', function (TicketService $tickets): void {
    DB::table('tickets')->where('status', 'validated')->select('id')->chunkById(100, function ($rows) use ($tickets): void {
        foreach ($rows as $ticket) {
            $tickets->settle($ticket->id);
        }
    });
});
Schedule::command('lab:settle')->everyMinute()->withoutOverlapping(10);

Artisan::command('lab:reconcile', function (): int {
    $errors = 0;
    foreach (DB::table('portfolios')->lazyById() as $p) {
        $valid = DB::transaction(function () use ($p): bool {
            $balance = DB::table('portfolios')->where('id', $p->id)->lockForUpdate()->value('available_balance');
            $sum = '0.00';
            foreach (DB::table('portfolio_transactions')->where('portfolio_id', $p->id)->orderBy('id')->cursor() as $row) {
                $sum = DecimalMath::add($sum, (string) $row->amount);
                if (DecimalMath::comp($sum, (string) $row->balance_after) !== 0) {
                    return false;
                }
            }

            return DecimalMath::comp($sum, (string) $balance) === 0;
        });
        if (! $valid) {
            $this->error($p->uuid);
            $errors++;
        }
    }

    return $errors ? 1 : 0;
});
Schedule::command('lab:reconcile')->daily();

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');
