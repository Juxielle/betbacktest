<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Backtesting\Engine;
use App\Domains\Backtesting\Metrics;
use App\Domains\Simulation\Football;
use App\Models\User;
use Database\Seeders\DemoMatchesSeeder;
use Database\Seeders\PlansCoreSeeder;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class LabTest extends TestCase
{
    public function test_asian_goal_totals(): void
    {
        $football = new Football;
        foreach ([
            'OVER_2.5' => 'won', 'UNDER_2.5' => 'lost',
            'OVER_2.75' => 'half_won', 'UNDER_2.75' => 'half_lost',
            'OVER_3.0' => 'void', 'UNDER_3.0' => 'void',
            'OVER_3.25' => 'half_lost', 'UNDER_3.25' => 'half_won',
        ] as $selection => $expected) {
            $this->assertSame($expected, $football->verdict(2, 1, $selection));
        }
    }

    use RefreshDatabase;

    #[TestWith(['Europa_League', '2025-2026', 0, 3])]
    #[TestWith(['CAN', '2025', 0, 0])]
    #[TestWith(['World_Cup', '2006', 1, 1])]
    #[TestWith(['World_Cup', '2026', 0, 0])]
    public function test_mobile_training_result_and_history_use_the_archived_score(string $competition, string $season, int $home, int $away): void
    {
        $archive = storage_path("app/private/training/{$competition}_{$season}.json");
        if (! is_file($archive)) {
            $this->markTestSkipped("Archive absente pour $competition $season");
        }
        $page = $this->getJson("/api/v1/training?competition=$competition&season=$season&day=17")
            ->assertOk()->assertJsonCount(1, 'data.matches')->json('data');
        $match = $page['matches'][0];
        $this->assertSame('Finale', $match['round_label']);
        $refund = $competition === 'World_Cup' && $season === '2026';
        $quote = $refund ? collect($match['odds'])->firstWhere('selection', 'DNB_HOME') : $match['odds'][0];
        $id = (string) Str::uuid();
        $item = [
            'client_mutation_id' => (string) Str::uuid(), 'portfolio_id' => $this->portfolio,
            'stake' => '10', 'selections' => [$quote['uuid']],
            'instant' => true, 'training' => true, 'batch' => $id,
        ];
        $ticket = $this->postJson('/api/v1/sync', ['mutations' => [$item]], ['Idempotency-Key' => $id])
            ->assertOk()->assertJsonPath('data.results.0.status', 'accepted')->json('data.results.0.ticket');
        $leg = json_decode($ticket['selections'], true)[0];
        $this->assertSame($home, $leg['actual_score']['home_score']);
        $this->assertSame($away, $leg['actual_score']['away_score']);
        $this->assertArrayNotHasKey('prediction_model', $leg);
        $this->assertArrayNotHasKey('simulated_score', $leg);
        if ($refund) {
            $this->assertSame('void', $leg['verdict']);
            $this->assertSame('refunded', $ticket['status']);
            $this->assertEquals(10, $ticket['payout']);
        }
        $this->getJson('/api/v1/tickets?simulation_id='.$ticket['simulation_id'])
            ->assertOk()->assertJsonPath('data.data.0.uuid', $ticket['uuid']);
    }

    public function test_model_test_returns_archive_results_without_creating_tickets_or_debiting_balance(): void
    {
        if (! is_file(storage_path('app/private/training/Premier_League_2024-2025.json'))) {
            $this->markTestSkipped('Archive absente');
        }
        $quotes = collect($this->getJson('/api/v1/training?competition=Premier_League&season=2024-2025&day=1')
            ->assertOk()->json('data.matches.0.odds'));
        $home = $quotes->firstWhere('selection', '1');
        $draw = $quotes->firstWhere('selection', 'X');
        $url = '/api/v1/training/model-test';
        $halfWin = $quotes->firstWhere('selection', 'AH_HOME_-3');
        $this->postJson($url, ['stake' => '200.00', 'tickets' => [
            [$quotes->firstWhere('selection', 'AH_HOME_-4')['uuid']],
            [$halfWin['uuid']],
            [$quotes->firstWhere('selection', 'AH_AWAY_3')['uuid']],
            [$quotes->firstWhere('selection', 'NO_BTTS')['uuid']],
            [$quotes->firstWhere('selection', 'UNDER_2.5')['uuid']],
        ]])->assertOk()
            ->assertJsonPath('data.0.status', 'refunded')->assertJsonPath('data.0.payout', '200.00')
            ->assertJsonPath('data.1.legs.0.verdict', 'half_won')
            ->assertJsonPath('data.1.payout', number_format(100 * (1 + (float) $halfWin['odds']), 2, '.', ''))
            ->assertJsonPath('data.2.legs.0.verdict', 'half_lost')->assertJsonPath('data.2.payout', '100.00')
            ->assertJsonPath('data.3.status', 'won')->assertJsonPath('data.4.status', 'won');
        $this->postJson($url, ['stake' => '200.00', 'tickets' => [[$home['uuid']], [$draw['uuid']]]])
            ->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.legs.0.actual_score.home_score', 1)
            ->assertJsonPath('data.0.status', 'won')
            ->assertJsonPath('data.0.payout', number_format(200 * (float) $home['odds'], 2, '.', ''))
            ->assertJsonPath('data.1.status', 'lost')->assertJsonPath('data.1.payout', '0.00');
        $this->postJson($url, ['stake' => '10', 'tickets' => [[$home['uuid'], $draw['uuid']]]])->assertUnprocessable();
        $this->postJson($url, ['stake' => '0', 'tickets' => []])->assertUnprocessable();
        $tickets = [[$draw['uuid']], [$home['uuid']]];
        $this->postJson($url, ['tickets' => $tickets, 'stakes' => ['8.21']])->assertUnprocessable();
        $this->postJson($url, ['tickets' => $tickets, 'stakes' => ['8.21', '0']])->assertUnprocessable();
        $this->postJson($url, ['tickets' => $tickets, 'stakes' => ['8.21', '10.00']])
            ->assertOk()->assertJsonPath('data.0.payout', '0.00')
            ->assertJsonPath('data.1.payout', number_format(10 * (float) $home['odds'], 2, '.', ''));
        $this->assertDatabaseCount('tickets', 0);
        $this->assertDatabaseCount('ticket_settlements', 0);
        $this->assertDatabaseCount('portfolio_transactions', 1);
        $this->assertDatabaseHas('portfolios', ['uuid' => $this->portfolio, 'available_balance' => '100.00']);
    }

    #[TestWith(['dynamic-7'])]
    #[TestWith(['meta'])]
    public function test_model_uses_only_prior_results_and_preserves_model_in_history(string $model): void
    {
        if (! is_file(storage_path('app/private/training/Premier_League_2024-2025.json'))) {
            $this->markTestSkipped('Archive absente');
        }
        $past = $this->getJson('/api/v1/training/model-history?before=2024-10-05')->assertOk()->json('data');
        $this->assertNotEmpty($past);
        $this->assertLessThan('2024-10-05', max(array_column($past, 'date')));
        $matches = $this->getJson('/api/v1/training?competition=Premier_League&season=2024-2025&day=1')->assertOk()->json('data.matches');
        $item = [
            'client_mutation_id' => (string) Str::uuid(), 'portfolio_id' => $this->portfolio,
            'stake' => '10', 'instant' => true, 'training' => true, 'prediction_model' => $model,
            'selections' => [$matches[0]['odds'][0]['uuid'], $matches[1]['odds'][0]['uuid']],
        ];
        $ticket = $this->postJson('/api/v1/sync', ['mutations' => [$item]], ['Idempotency-Key' => (string) Str::uuid()])
            ->assertOk()->assertJsonPath('data.results.0.status', 'accepted')->json('data.results.0.ticket');
        $this->assertNotNull($ticket['payout']);
        $history = $this->getJson('/api/v1/tickets?simulation_id='.$ticket['simulation_id'])->assertOk()->json('data.data.0');
        $this->assertSame($ticket['selections'], $history['selections']);
        foreach (json_decode($history['selections'], true) as $leg) {
            $this->assertSame($model, $leg['prediction_model']);
            $this->assertArrayHasKey('actual_score', $leg);
        }
    }

    public function test_training_calendar_groups_only_matches_of_the_requested_date(): void
    {
        if (! is_file(storage_path('app/private/training/Premier_League_2024-2025.json'))) {
            $this->markTestSkipped('Archives locales non importées');
        }
        $dates = $this->getJson('/api/v1/training/dates')->assertOk()->json('data');
        $this->assertContains('2024-10-05', $dates);
        $this->assertNotContains('1900-01-01', $dates);
        $groups = $this->getJson('/api/v1/training?date=2024-10-05')->assertOk()->json('data');
        $this->assertGreaterThan(1, count($groups));
        $this->assertCount(count($groups), array_unique(array_column($groups, 'id')));
        foreach ($groups as $group) {
            $this->assertNotEmpty($group['matches']);
            foreach ($group['matches'] as $match) {
                $this->assertStringStartsWith('2024-10-05', $match['kickoff_at']);
                $this->assertArrayNotHasKey('score', $match);
            }
        }
        $this->getJson('/api/v1/training?date=1900-01-01')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/training?date=2024-02-31')->assertUnprocessable();
    }

    public function test_training_catalog_and_mobile_round_filter(): void
    {
        if (! is_file(storage_path('app/private/competitions.json'))) {
            $this->markTestSkipped('Catalogue local non importé');
        }
        $catalog = $this->getJson('/api/v1/training/competitions')->assertOk()->json('data');
        foreach ($catalog as $competition) {
            if (! $competition['seasons']) {
                continue;
            }
            $base = '/api/v1/training?competition='.$competition['id'].'&season='.end($competition['seasons']);
            $page = $this->getJson($base.'&day=1')->assertOk()->json('data');
            $this->assertNotEmpty($page['matches']);
            $this->assertSame([1], array_values(array_unique(array_column($page['matches'], 'day'))));
            $this->assertArrayNotHasKey('score', $page['matches'][0]);
            $this->assertGreaterThan(count($page['matches']), $page['total']);
            $first = $page['days'][0]['day'];
            if ($first < 0) {
                $this->getJson($base.'&day='.$first)->assertOk()->assertJsonPath('data.matches.0.day', $first);
            }
        }
    }

    private User $user;

    private string $portfolio;

    private array $matches;

    protected function setUp(): void
    {
        parent::setUp();
        $this->freezeTime();
        $this->seed([PlansCoreSeeder::class, DemoMatchesSeeder::class]);
        $this->user = User::factory()->create();
        $this->actingAs($this->user, 'sanctum');
        $this->portfolio = $this->postJson('/api/v1/portfolios', ['name' => 'Test', 'currency' => 'EUR', 'initial_capital' => '100.00'])->assertCreated()->json('data.uuid');
        $this->matches = $this->getJson('/api/v1/sync/pull')->assertOk()->json('data.matches');
    }

    public function test_virtual_balance_replaces_the_previous_amount_and_preserves_initial_capital(): void
    {
        $headers = ['Idempotency-Key' => (string) Str::uuid()];
        $url = '/api/v1/portfolios/balance';
        $data = ['currency' => 'EUR', 'amount' => '12.35'];
        foreach (['-1', '1.001'] as $amount) {
            $this->putJson($url, ['amount' => $amount] + $data, $headers)->assertUnprocessable();
        }
        $this->putJson($url, ['currency' => 'USD'] + $data, $headers)->assertUnprocessable();
        $this->putJson($url, $data, $headers)->assertOk();
        $this->putJson($url, $data, $headers)->assertOk();
        $this->putJson($url, ['amount' => '10'] + $data, $headers)->assertConflict();
        $this->assertDatabaseHas('portfolios', ['uuid' => $this->portfolio, 'initial_capital' => 100, 'available_balance' => '12.35']);
        $this->assertDatabaseHas('portfolio_transactions', ['uuid' => $headers['Idempotency-Key'], 'amount' => '-87.65', 'balance_after' => '12.35']);
        foreach (['0.00', '897.90', '500.00'] as $amount) {
            $this->putJson($url, ['amount' => $amount] + $data, ['Idempotency-Key' => (string) Str::uuid()])
                ->assertOk()->assertJsonPath('data.balance', $amount);
        }
        $this->putJson($url, $data, $headers)->assertOk()->assertJsonPath('data.balance', '500.00');
        $this->postJson('/api/v1/portfolios', ['name' => 'Autre', 'currency' => 'EUR', 'initial_capital' => '100'])->assertConflict();
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->putJson($url, $data, ['Idempotency-Key' => (string) Str::uuid()])->assertOk();
        $this->getJson('/api/v1/portfolios')->assertJsonCount(1, 'data')->assertJsonPath('data.0.available_balance', '12.35');
    }

    private function input(int $n = 1): array
    {
        return ['portfolio_id' => $this->portfolio, 'stake' => '10.00', 'selections' => array_map(fn ($m) => collect($m['odds'])->firstWhere('selection', '1')['uuid'], array_slice($this->matches, 0, $n))];
    }

    private function premium(): void
    {
        $this->postJson('/api/v1/subscriptions', ['plan_slug' => 'premium', 'billing_cycle' => 'monthly', 'payment_provider' => 'sandbox'], ['Idempotency-Key' => Str::uuid()->toString()])->assertCreated();
    }

    private function finish(int $i, bool $void = false, bool $loss = false): void
    {
        DB::table('matches')->where('uuid', $this->matches[$i]['uuid'])->update(['void' => $void, 'home_score' => $loss ? 0 : 3, 'away_score' => 1, 'result_at' => now()]);
    }

    public function test_history_is_filtered_before_pagination_and_scoped_to_owner(): void
    {
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $this->postJson('/api/v1/sync', ['mutations' => [$this->input() + ['client_mutation_id' => (string) Str::uuid()]]], $key)->assertOk();
        $url = '/api/v1/tickets?';
        $this->getJson($url.http_build_query(['from' => now()->toDateTimeString()]))->assertJsonPath('data.total', 1);
        $this->getJson($url.http_build_query(['until' => now()->toDateTimeString()]))->assertJsonPath('data.total', 0);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->getJson($url)->assertJsonPath('data.total', 0);
    }

    public function test_history_separates_simulations_at_the_same_time_and_preserves_retries(): void
    {
        $item = fn () => $this->input() + ['instant' => true, 'client_mutation_id' => (string) Str::uuid()];
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $batch = ['mutations' => [$item(), $item()]];
        $first = $this->postJson('/api/v1/sync', $batch, $key)->assertOk()->json('data.results.0.ticket.simulation_id');
        $this->assertTrue(Str::isUuid($first));
        $this->postJson('/api/v1/sync', $batch, $key)->assertJsonPath('data.results.1.ticket.simulation_id', $first);
        $this->postJson('/api/v1/sync', ['mutations' => [$item()]], ['Idempotency-Key' => (string) Str::uuid()])->assertOk();
        $this->postJson('/api/v1/tickets', $this->input())->assertCreated();

        $url = '/api/v1/tickets?simulation_id=';
        $this->getJson($url.$first)->assertOk()->assertJsonPath('data.total', 2)->assertJsonCount(3, 'data.simulations');
        $this->getJson($url.'unassigned')->assertJsonPath('data.total', 1);
        $this->getJson($url.'invalid')->assertUnprocessable();
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->getJson($url.$first)->assertJsonPath('data.total', 0)->assertJsonCount(0, 'data.simulations');
    }

    public function test_duplicate_validation_and_settlement(): void
    {
        $id = $this->postJson('/api/v1/tickets', $this->input())->assertCreated()->json('data.uuid');
        $key = ['Idempotency-Key' => Str::uuid()->toString()];
        for ($i = 0; $i < 2; $i++) {
            $this->postJson("/api/v1/tickets/$id/validate", [], $key)->assertOk();
        }
        $this->assertDatabaseHas('portfolios', ['available_balance' => 90]);
        $this->travel(5)->hours();
        $this->finish(0);
        $this->artisan('lab:settle')->assertSuccessful();
        $this->artisan('lab:settle')->assertSuccessful();
        $this->assertDatabaseHas('portfolios', ['available_balance' => '108.60']);
        $this->assertDatabaseCount('portfolio_transactions', 3);
        $this->assertDatabaseCount('ticket_settlements', 1);
        $this->artisan('lab:reconcile')->assertSuccessful();
    }

    public function test_sync_handles_insufficient_funds_duplicates_and_cutoff(): void
    {
        $a = $this->input() + ['client_mutation_id' => Str::uuid()->toString()];
        $b = array_replace($a, ['stake' => '91.00', 'client_mutation_id' => Str::uuid()->toString()]);
        $key = ['Idempotency-Key' => Str::uuid()->toString()];
        $this->postJson('/api/v1/sync', ['mutations' => [$a, $b]], $key)->assertOk()->assertJsonPath('data.results.0.status', 'accepted')->assertJsonPath('data.results.1.status', 'rejected');
        $this->travelTo($this->matches[0]['kickoff_at']);
        $this->postJson('/api/v1/sync', ['mutations' => [$a, $b]], $key)->assertOk()->assertJsonPath('data.results.0.status', 'accepted')->assertJsonPath('data.results.1.status', 'expired');
        $this->assertDatabaseCount('tickets', 1);
    }

    public function test_training_markets_and_quarter_handicap_returns(): void
    {
        $football = new Football;
        foreach (range(0, 5) as $goals) {
            $this->assertSame('won', $football->verdict($goals, 0, "UNDER_{$goals}.5"));
            $this->assertSame('won', $football->verdict($goals, 1, "OVER_{$goals}.5"));
        }
        $this->assertSame('won', $football->verdict(1, 1, '1X'));
        $this->assertSame('lost', $football->verdict(1, 1, '12'));
        $this->assertSame('won', $football->verdict(1, 1, 'BTTS'));
        foreach (['AH_HOME_-3' => ['half_won', 15], 'AH_AWAY_3' => ['half_lost', 5], 'AH_HOME_-4' => ['void', 10]] as $selection => [$expected,$return]) {
            $verdict = $football->verdict(2, 1, $selection);
            $this->assertSame($expected, $verdict);
            $uuid = $this->postJson('/api/v1/tickets', $this->input())->assertCreated()->json('data.uuid');
            $id = DB::table('tickets')->where('uuid', $uuid)->value('id');
            DB::table('tickets')->where('id', $id)->update(['status' => 'validated', 'selections' => json_encode([['training' => true, 'verdict' => $verdict, 'locked_odds' => '2.00']])]);
            $this->artisan('lab:settle')->assertSuccessful();
            $this->assertDatabaseHas('ticket_settlements', ['ticket_id' => $id, 'payout' => $return]);
        }
    }

    public function test_instant_batch_shares_scores_and_settles_only_once(): void
    {
        $items = [];
        foreach ([1, 2, 1] as $i => $size) {
            $items[] = $this->input($size) + ['instant' => true, 'client_mutation_id' => (string) Str::uuid()];
        }
        $items[2]['selections'][0] = collect($this->matches[0]['odds'])->firstWhere('selection', 'X2')['uuid'];
        $items[] = array_replace($items[0], ['stake' => '80', 'client_mutation_id' => (string) Str::uuid()]);
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $results = $this->postJson('/api/v1/sync', ['mutations' => $items], $key)->assertOk()->assertJsonPath('data.results.3.status', 'rejected')->json('data.results');
        $tickets = array_column($results, 'ticket');
        $this->assertCount(3, $tickets);
        $this->assertEqualsCanonicalizing(['won', 'lost'], [$tickets[0]['status'], $tickets[2]['status']]);
        $legs = json_decode($tickets[1]['selections'], true);
        $this->assertCount(2, $legs);
        $this->assertSame(json_decode($tickets[0]['selections'], true)[0]['simulated_score'], $legs[0]['simulated_score']);
        $this->assertSame(in_array('lost', array_column($legs, 'verdict'), true) ? 'lost' : 'won', $tickets[1]['status']);
        $this->assertDatabaseHas('matches', ['uuid' => $this->matches[0]['uuid'], 'result_at' => null, 'home_score' => null]);
        $this->postJson('/api/v1/sync', ['mutations' => array_slice($items, 0, 3)], $key)->assertOk()->assertJsonPath('data.results.1.ticket.selections', $tickets[1]['selections']);
        $this->assertDatabaseCount('ticket_settlements', 3);
        $this->assertDatabaseCount('portfolio_transactions', 7);
        $this->artisan('lab:reconcile')->assertSuccessful();
    }

    public function test_void_and_loss_on_combined_tickets(): void
    {
        $this->premium();
        foreach ([1, 2, 3, 4] as $n) {
            $id = $this->postJson('/api/v1/tickets', $this->input($n))->assertCreated()->json('data.uuid');
            $this->postJson("/api/v1/tickets/$id/validate", [], ['Idempotency-Key' => Str::uuid()->toString()])->assertOk();
        }
        $this->travel(9)->hours();
        $this->finish(0, true);
        $this->finish(1);
        $this->finish(2, false, true);
        $this->artisan('lab:settle')->assertSuccessful();
        $this->assertDatabaseHas('ticket_settlements', ['status' => 'refunded', 'payout' => 10]);
        $this->assertDatabaseHas('ticket_settlements', ['status' => 'won', 'payout' => '18.70']);
        $this->assertSame(2, DB::table('tickets')->where('status', 'lost')->count());
        $this->artisan('lab:reconcile')->assertSuccessful();
    }

    public function test_ledger_filters_before_pagination_and_excludes_end_of_period(): void
    {
        $url = "/api/v1/portfolios/{$this->portfolio}/transactions";
        $start = now()->startOfDay();
        $this->travelTo($start->copy()->addDay());
        $portfolioId = DB::table('portfolios')->where('uuid', $this->portfolio)->value('id');
        DB::transaction(function () use ($portfolioId) {
            $ledger = app(\App\Domains\Simulation\Ledger::class);
            for ($i = 0; $i < 51; $i++) {
                $ledger->post($portfolioId, 'admin_adjustment', '-1.00');
            }
        });
        $this->getJson($url.'?'.http_build_query([
            'from' => $start->toDateTimeString(), 'until' => now()->toDateTimeString(),
        ]))->assertOk()->assertJsonPath('data.total', 1)->assertJsonPath('data.data.0.type', 'initial_capital');
        $this->getJson($url.'?'.http_build_query(['from' => now()->toDateTimeString()]))
            ->assertOk()->assertJsonPath('data.total', 51)->assertJsonPath('data.last_page', 2)
            ->assertJsonPath('data.data.0.type', 'admin_adjustment');
        $this->getJson($url.'?page=0')->assertUnprocessable();
    }

    public function test_ownership_quota_and_cancellation(): void
    {
        $id = $this->postJson('/api/v1/tickets', $this->input(2))->json('data.uuid');
        $this->postJson("/api/v1/tickets/$id/validate", [], ['Idempotency-Key' => Str::uuid()->toString()])->assertForbidden();
        $id = $this->postJson('/api/v1/tickets', $this->input())->json('data.uuid');
        $this->postJson("/api/v1/tickets/$id/validate", [], ['Idempotency-Key' => Str::uuid()->toString()])->assertOk();
        $this->postJson("/api/v1/tickets/$id/cancel")->assertOk();
        $this->postJson("/api/v1/tickets/$id/cancel")->assertConflict();
        $this->getJson('/api/v1/tickets?state=cancelled')->assertOk()
            ->assertJsonPath('data.total', 1)->assertJsonPath('data.data.0.uuid', $id);
        $this->getJson('/api/v1/tickets?state=finished')->assertOk()
            ->assertJsonPath('data.total', 0)->assertJsonCount(0, 'data.simulations');
        $this->assertDatabaseHas('portfolios', ['available_balance' => 100]);
        $this->actingAs(User::factory()->create(), 'sanctum')->getJson("/api/v1/tickets/$id")->assertNotFound();
    }

    public function test_historical_cutoff_and_walk_forward(): void
    {
        $id = $this->postJson('/api/v1/strategies', ['name' => 'Test', 'selection' => '1', 'stake' => '5', 'min_odds' => '1.5', 'max_odds' => '3'])->assertCreated()->json('data.uuid');
        $params = ['strategy_id' => $id, 'from' => now()->subDays(100)->toDateString(), 'to' => now()->toDateString(), 'walk_forward' => true, 'initial_capital' => '1000', 'data_origin' => 'synthetic_dev'];
        $key = ['Idempotency-Key' => Str::uuid()->toString()];
        $this->postJson('/api/v1/backtests', $params, $key)->assertForbidden();
        $this->premium();
        $m = DB::table('matches')->orderBy('id')->first();
        DB::table('odds_snapshots')->insert(['uuid' => Str::uuid(), 'match_id' => $m->id, 'selection' => '1', 'captured_at' => $m->kickoff_at, 'odds' => '99']);
        $uuid = $this->postJson('/api/v1/backtests', $params, $key)->assertStatus(202)->json('data.uuid');
        $this->postJson('/api/v1/backtests', $params, $key)->assertJsonPath('data.uuid', $uuid);
        $this->getJson("/api/v1/backtests/$uuid")->assertOk()->assertJsonPath('data.status', 'completed')->assertJsonCount(90, 'data.report.bets')->assertJsonCount(2, 'data.report.windows')->assertJsonPath('data.report.refunded_bets', 5);
    }

    public function test_metrics_exclude_refunds(): void
    {
        $bets = [['status' => 'void', 'stake' => '50', 'payout' => '50']];
        $this->assertNull(Metrics::summarize($bets, '100')['yield_pct']);
        $bets[] = ['status' => 'lost', 'stake' => '10', 'payout' => '0'];
        $report = Metrics::summarize($bets, '100');
        $this->assertSame('-100.0000', $report['yield_pct']);
        $this->assertSame('-10.0000', $report['roi_pct']);
        $this->assertSame('10.0000', $report['max_drawdown_pct']);
    }

    public function test_overlapping_matches_cannot_spend_unsettled_winnings(): void
    {
        $day = now()->subDays(3)->startOfDay();
        foreach ([10, 11, 12, 13] as $hour) {
            $kickoff = $day->copy()->addHours($hour);
            $id = DB::table('matches')->insertGetId([
                'uuid' => Str::uuid(), 'data_origin' => 'verified_historical', 'home' => 'A', 'away' => 'B',
                'kickoff_at' => $kickoff, 'result_at' => $kickoff->copy()->addHours(2), 'home_score' => 1, 'away_score' => 0,
            ]);
            if ($hour !== 13) {
                DB::table('odds_snapshots')->insert(['uuid' => Str::uuid(), 'match_id' => $id, 'selection' => '1', 'captured_at' => $kickoff->copy()->subMinute(), 'odds' => '2.0000']);
            }
        }
        $metrics = app(Engine::class)->simulate([
            'rules' => ['stake' => '10', 'selection' => '1', 'min_odds' => '1.5', 'max_odds' => '3'],
            'data_origin' => 'verified_historical', 'from' => $day->toDateString(), 'to' => $day->toDateString(),
            'as_of' => now()->toDateTimeString(), 'initial_capital' => '10', 'limit' => 100, 'walk_forward' => false,
        ]);
        $this->assertSame(1, $metrics['won_bets']);
        $this->assertSame(2, $metrics['insufficient_balance_count']);
        $this->assertSame(1, $metrics['missing_odds_count']);
        $this->assertContains('LOW_SAMPLE_SIZE', $metrics['warnings']);
    }

    public function test_verification_link_and_stale_price_are_enforced(): void
    {
        $this->user->forceFill(['email_verified_at' => null])->save();
        $id = $this->postJson('/api/v1/tickets', $this->input())->assertCreated()->json('data.uuid');
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $this->postJson("/api/v1/tickets/$id/validate", [], $key)->assertForbidden();
        Notification::fake();
        $this->postJson('/api/v1/email/verification-notification')->assertOk();
        Notification::assertSentTo($this->user, VerifyEmail::class, function ($notification): bool {
            $this->getJson($notification->toMail($this->user)->actionUrl)->assertOk();

            return true;
        });
        $this->user->refresh();
        $match = DB::table('matches')->where('uuid', $this->matches[0]['uuid'])->firstOrFail();
        DB::table('odds_snapshots')->insert(['uuid' => Str::uuid(), 'match_id' => $match->id, 'selection' => '1', 'captured_at' => now(), 'odds' => '1.5000']);
        $this->postJson("/api/v1/tickets/$id/validate", [], $key)->assertConflict();
        $this->assertDatabaseCount('portfolio_transactions', 1);
        $this->postJson('/api/v1/staking/preview', ['portfolio_id' => $this->portfolio, 'method' => 'percentage', 'percentage' => '2.5', 'odds' => '1.5000'])->assertOk()->assertJsonPath('data.suggested_stake', '2.50');
    }
}
