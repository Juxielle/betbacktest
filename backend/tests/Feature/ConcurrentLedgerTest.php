<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Simulation\TicketService;
use App\Models\User;
use Database\Seeders\DemoMatchesSeeder;
use Database\Seeders\PlansCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Tests\TestCase;

final class ConcurrentLedgerTest extends TestCase
{
    public function test_two_parallel_stakes_cannot_overdraw(): void
    {
        $database = DB::getDatabaseName();
        if (DB::getDriverName() !== 'mysql' || ! preg_match('/^betlab_ci_[a-z0-9]+$/D', $database)) {
            $this->markTestSkipped('Requires a dedicated betlab_ci_* MySQL database.');
        }
        // The two workers require committed fixtures. Rebuild the isolated schema before the next transactional test.
        RefreshDatabaseState::$migrated = false;
        $this->artisan('migrate')->assertSuccessful();
        $this->seed([PlansCoreSeeder::class, DemoMatchesSeeder::class]);
        $user = User::factory()->create();
        $this->actingAs($user, 'sanctum');
        $portfolio = $this->postJson('/api/v1/portfolios', ['name' => 'Parallel', 'currency' => 'EUR', 'initial_capital' => '100'])->assertCreated()->json('data.uuid');
        $selection = $this->getJson('/api/v1/matches')->json('data.0.odds.0.uuid');
        $worker = <<<'PHP'
 require 'vendor/autoload.php';
 $app=require 'bootstrap/app.php';
 $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
 if(!app()->environment('testing')||DB::getDatabaseName()!==$argv[1]){exit(2);}
 $user=App\Models\User::findOrFail($argv[2]);
 echo 'ready';
 try{
 app(App\Domains\Simulation\TicketService::class)->validate($user,$argv[3],$argv[4]);
 echo 'accepted';
 }catch(Symfony\Component\HttpKernel\Exception\HttpException $e){
 if($e->getStatusCode()!==422){throw $e;}
 echo 'rejected';
 }
 PHP;
        $config = DB::connection()->getConfig();
        $workers = [];
        for ($i = 0; $i < 2; $i++) {
            $id = app(TicketService::class)->draft($user, ['portfolio_id' => $portfolio, 'selections' => [$selection], 'stake' => '70.00']);
            $workers[] = new Process([PHP_BINARY, '-r', $worker, $database, (string) $user->id, $id, (string) Str::uuid()], base_path(), ['APP_ENV' => 'testing', 'DB_CONNECTION' => 'mysql', 'DB_DATABASE' => $database, 'DB_HOST' => $config['host'], 'DB_PORT' => (string) $config['port'], 'DB_USERNAME' => $config['username'], 'DB_PASSWORD' => $config['password'], 'DB_URL' => '', 'CACHE_STORE' => 'array', 'SESSION_DRIVER' => 'array'], null, 20);
        }
        DB::transaction(function () use ($workers, $user): void {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();
            foreach ($workers as $process) {
                $process->start();
            }
            foreach ($workers as $process) {
                $this->assertTrue($process->waitUntil(fn ($type, $text) => str_contains($text, 'ready')), $process->getErrorOutput());
            }
        });
        $states = [];
        foreach ($workers as $process) {
            $this->assertSame(0, $process->wait(), $process->getErrorOutput().$process->getOutput());
            $states[] = $process->getOutput();
        }
        $this->assertEqualsCanonicalizing(['readyaccepted', 'readyrejected'], $states);
        $this->assertDatabaseHas('portfolios', ['uuid' => $portfolio, 'available_balance' => '30.00']);
        $this->artisan('lab:reconcile')->assertSuccessful();
    }
}
