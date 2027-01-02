<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Simulation\Football;
use App\Domains\Sports\FeedStore;
use App\Domains\Sports\SportsSync;
use App\Domains\Sports\VirtualOdds;
use App\Models\User;
use Database\Seeders\PlansCoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

final class SportsTest extends TestCase
{
    use RefreshDatabase;

    private array $row;

    private string $wallet;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->setTime(10, 0));
        $this->seed(PlansCoreSeeder::class);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->wallet = $this->postJson('/api/v1/portfolios', ['name' => 'Test', 'currency' => 'EUR', 'initial_capital' => '100.00'])->assertCreated()->json('data.uuid');
        config(['betlab.providers.api_football.api_key' => 'test', 'betlab.providers.the_odds_api.api_key' => null]);
        $this->row = ['fixture' => ['id' => 42, 'timestamp' => now()->addHour()->timestamp, 'status' => ['short' => 'NS']],
            'league' => ['id' => 2, 'season' => 2026, 'round' => 'Final'], 'teams' => ['home' => ['name' => 'A'], 'away' => ['name' => 'B']]];
        Http::fake(function ($request) {
            if (str_contains($request->url(), 'the-odds-api.com')) {
                return Http::response([['home_team' => 'A', 'away_team' => 'B', 'commence_time' => gmdate('c', $this->row['fixture']['timestamp']),
                    'bookmakers' => [['title' => 'Second', 'last_update' => now()->toIso8601String(),
                        'markets' => [['key' => 'h2h', 'outcomes' => [['name' => 'Draw', 'price' => 3.50]]]]]]]]);
            }
            $response = match (parse_url($request->url(), PHP_URL_PATH)) {
                '/leagues' => [['league' => ['id' => 2], 'seasons' => [['current' => true, 'year' => 2026]]]],
                '/fixtures' => [$this->row],
                '/odds' => [['fixture' => ['id' => 42], 'update' => now()->toIso8601String(), 'bookmakers' => [['name' => 'Book', 'bets' => [['name' => 'Match Winner', 'values' => [['value' => 'Draw', 'odd' => '3.20']]]]]]]],
                default => [],
            };

            return Http::response(compact('response'));
        });
        app(SportsSync::class)->run(true);
    }

    private function submit(string $quote, bool $instant = false): array
    {
        $id = (string) Str::uuid();

        return $this->postJson('/api/v1/sync', ['mutations' => [['client_mutation_id' => $id, 'portfolio_id' => $this->wallet, 'stake' => '10', 'instant' => $instant, 'prediction_model' => 'hybrid', 'selections' => [$quote]]]], ['Idempotency-Key' => $id])->assertOk()->json('data.results.0');
    }

    public function test_official_score_settles_once(): void
    {
        $m = $this->getJson('/api/v1/sports?view=next&league=2')->assertOk()->assertJsonCount(1, 'data.matches')->json('data.matches.0');
        $quote = $m['odds'][0]['uuid'];
        $this->assertSame('rejected', $this->submit($quote, true)['status']);
        $this->assertSame('validated', $this->submit($quote)['ticket']['status']);
        $this->travel(65)->minutes();
        $this->row['fixture']['status']['short'] = '1H';
        $this->row['goals'] = ['home' => 1, 'away' => 0];
        app(SportsSync::class)->run(true);
        $this->artisan('lab:settle')->assertSuccessful();
        $this->assertSame('expired', $this->submit($quote)['status']);
        $this->assertDatabaseHas('tickets', ['status' => 'validated']);
        $this->getJson('/api/v1/sports?view=current')->assertJsonCount(0, 'data.matches.0.odds');
        $this->travel(3)->hours();
        $this->row['fixture']['status']['short'] = 'PEN';
        $this->row['score']['fulltime'] = ['home' => 1, 'away' => 1];
        foreach ([1, 2] as $i) {
            app(SportsSync::class)->run(true);
            $this->artisan('lab:settle')->assertSuccessful();
        }
        $this->assertDatabaseCount('matches', 1);
        $this->assertDatabaseCount('ticket_settlements', 1);
        $this->assertDatabaseHas('portfolios', ['available_balance' => '122.00']);
        $leg = json_decode($this->getJson('/api/v1/tickets')->assertOk()->json('data.data.0.selections'), true)[0];
        $this->assertSame('hybrid', $leg['prediction_model']);
        $this->assertSame('won', $leg['verdict']);
        $this->travel(1)->day();
        $this->getJson('/api/v1/sports/history')->assertOk()->assertJsonPath('data.0.score', [1, 1]);
        $this->assertSame(1, $leg['actual_score']['away_score']);
        $this->row['score']['fulltime']['away'] = 2;
        app(SportsSync::class)->run(true);
        $this->assertDatabaseHas('matches', ['review' => 1, 'away_score' => 1]);
    }

    public function test_stale_postponed_and_cancelled(): void
    {
        $id = DB::table('odds_snapshots')->value('uuid');
        $this->submit($id);
        $this->travel(16)->minutes();
        $this->assertSame('odds_changed', $this->submit($id)['message']);
        $this->getJson('/api/v1/sports?view=next')->assertJsonCount(0, 'data.matches.0.odds');
        $this->row['fixture']['status']['short'] = 'PST';
        app(SportsSync::class)->run(true);
        $this->assertSame('expired', $this->submit($id)['status']);
        $this->row['fixture']['status']['short'] = 'CANC';
        app(SportsSync::class)->run(true);
        $this->artisan('lab:settle')->assertSuccessful();
        $this->assertDatabaseHas('tickets', ['status' => 'refunded']);
        $this->assertDatabaseHas('portfolios', ['available_balance' => '100.00']);
        $this->assertSame('AH_HOME_-3', FeedStore::code('Asian Handicap', 'Home -0.75'));
        $this->assertSame('OVER_2.5', FeedStore::code('Goals Over/Under', 'Over 2.5'));
    }

    public function test_second_source_and_suspended_prices(): void
    {
        config(['betlab.providers.the_odds_api.api_key' => 'test']);
        $this->travel(1)->minute();
        app(SportsSync::class)->run(true);
        $quote = $this->getJson('/api/v1/sports?view=next')->assertOk()->json('data.matches.0.odds.0');
        $this->assertSame('3.5000', $quote['odds']);
        $this->assertSame(3, SportsSync::quota(true)['used']);
        $this->travel(1)->minute();
        app(FeedStore::class)->quotes(DB::table('matches')->first(), []);
        $this->assertSame('odds_changed', $this->submit($quote['uuid'])['message']);
    }

    public function test_fallback_settles_league_and_flags_unconfirmed_cup_score(): void
    {
        $store = app(FeedStore::class);
        $league = DB::table('sports_leagues')->find(39);
        $event = ['id' => 'ev1', 'sport_key' => $league->sport_key, 'home_team' => 'Blue', 'away_team' => 'Red', 'commence_time' => now()->addHour()->toIso8601String()];
        $store->event($event, $league);
        $store->event($event, $league);
        $this->assertDatabaseCount('matches', 2);
        $m = DB::table('matches')->where('odds_event_id', 'ev1')->first();
        $store->quotes($m, [['name' => 'Test', 'update' => now()->toIso8601String(), 'bets' => [['name' => 'Match Winner', 'values' => [['value' => 'Home', 'odd' => 2]]]]]]);
        $id = DB::table('odds_snapshots')->where('match_id', $m->id)->value('uuid');
        $this->assertSame('validated', $this->submit($id)['ticket']['status']);
        $this->travel(3)->hours();
        $event += ['completed' => true, 'scores' => [['name' => 'Red', 'score' => '0'], ['name' => 'Blue', 'score' => '2']]];
        $store->event($event, $league);
        $this->artisan('lab:settle')->assertSuccessful();
        $this->assertDatabaseHas('portfolios', ['available_balance' => '110.00']);
        $cup = DB::table('sports_leagues')->find(2);
        $event['id'] = 'cup1';
        $event['sport_key'] = $cup->sport_key;
        $store->event($event, $cup);
        $this->assertDatabaseHas('matches', ['odds_event_id' => 'cup1', 'review' => true, 'result_at' => null]);
    }

    public function test_daily_odds_survive_refresh_until_kickoff(): void
    {
        config(['betlab.providers.the_odds_api.api_key' => 'test']);
        $this->travel(1)->minute();
        $sync = app(SportsSync::class);
        $sync->run(true);
        $quote = $this->getJson('/api/v1/sports?view=next')->json('data.matches.0.odds.0');
        $this->travel(58)->minutes();
        $sync->run(true);
        $sync->run();
        $this->assertSame(3, SportsSync::oddsToday()['used']);
        $this->getJson('/api/v1/sports?view=next')->assertJsonPath('data.matches.0.odds.0.uuid', $quote['uuid'])->assertJsonPath('data.matches.0.odds.0.age_minutes', 58);
        $this->assertSame('validated', $this->submit($quote['uuid'])['ticket']['status']);
        $this->travel(1)->minute();
        $this->assertSame('expired', $this->submit($quote['uuid'])['status']);
    }

    private function event(int $league, string $id, int $minutes): object
    {
        $l = DB::table('sports_leagues')->find($league);
        app(FeedStore::class)->event(['id' => $id, 'sport_key' => $l->sport_key, 'home_team' => $id.' Home', 'away_team' => $id.' Away',
            'commence_time' => now()->addMinutes($minutes)->toIso8601String()], $l);

        return DB::table('matches')->where('odds_event_id', $id)->first();
    }

    public function test_results_wait_for_last_game_and_prioritise_ticket_with_two_credits_left(): void
    {
        config(['betlab.providers.the_odds_api.api_key' => 'test']);
        $m = $this->event(140, 'ticket', 10);
        $this->event(140, 'late', 120);
        $this->event(39, 'other', 5);
        $this->event(140, 'tomorrow', 1440);
        app(FeedStore::class)->quotes($m, [['name' => 'Test', 'update' => now()->toIso8601String(), 'bets' => [['name' => 'Match Winner', 'values' => [['value' => 'Home', 'odd' => 2]]]]]]);
        $this->submit(DB::table('odds_snapshots')->where('match_id', $m->id)->value('uuid'));
        DB::table('sports_usage')->insert(['period' => SportsSync::oddsToday()['period'], 'used' => 14]);
        $sync = app(SportsSync::class);
        $this->getJson('/api/v1/tickets?state=pending')->assertOk()
            ->assertJsonPath('data.data.0.estimated_result_at', now()->addMinutes(225)->toIso8601String());
        $this->travel(130)->minutes();
        $sync->run(true);
        $this->assertSame(14, SportsSync::oddsToday()['used']);
        $this->travel(95)->minutes();
        $sync->run(true);
        $this->assertSame(16, SportsSync::oddsToday()['used']);
        Http::assertSent(fn ($r) => str_contains($r->url(), '/soccer_spain_la_liga/scores'));
        Http::assertNotSent(fn ($r) => str_contains($r->url(), '/soccer_epl/scores'));
    }

    public function test_four_competitions_with_pending_tickets_reserve_eight_credits(): void
    {
        config(['betlab.providers.the_odds_api.api_key' => 'test']);
        foreach ([39, 61, 140, 78] as $league) {
            $m = $this->event($league, 'm'.$league, 60);
            app(FeedStore::class)->quotes($m, [['name' => 'Test', 'update' => now()->toIso8601String(), 'bets' => [['name' => 'Match Winner', 'values' => [['value' => 'Home', 'odd' => 2]]]]]]);
            $id = DB::table('odds_snapshots')->where('match_id', $m->id)->value('uuid');
            $this->assertSame('validated', $this->submit($id)['ticket']['status']);
        }
        app(SportsSync::class)->run(true);
        $this->assertSame(6, SportsSync::oddsToday()['used']);
    }

    public function test_daily_selection_rotates_and_excludes_tomorrow(): void
    {
        config(['betlab.providers.the_odds_api.api_key' => 'test']);
        DB::table('sports_usage')->insert(['period' => SportsSync::oddsToday()['period'], 'used' => 6]);
        DB::table('sports_leagues')->where('id', 2)->update(['odds_checked_at' => now()->subDay()]);
        $this->event(39, 'early', 30);
        $this->event(61, 'one', 40);
        $this->event(61, 'two', 300);
        $this->event(78, 'tomorrow', 780);
        $this->event(78, 'also-tomorrow', 800);
        $this->event(78, 'next-day', 810);
        app(SportsSync::class)->run(true);
        Http::assertSent(fn ($r) => str_contains($r->url(), '/soccer_france_ligue_one/odds'));
        Http::assertNotSent(fn ($r) => str_contains($r->url(), '/soccer_germany_bundesliga/odds'));
        $this->assertSame(9, SportsSync::oddsToday()['used']);
    }

    public function test_daily_credits_cover_forced_calls_and_reset_at_libreville_midnight(): void
    {
        config(['betlab.providers.the_odds_api.api_key' => 'test', 'betlab.providers.the_odds_api.daily_quota' => 16]);
        $this->travelTo(now()->setTime(22, 59, 0));
        $sync = app(SportsSync::class);
        $day = SportsSync::oddsToday()['period'];
        DB::table('sports_usage')->insert(['period' => $day, 'used' => 9]);
        $sync->run(true);
        $this->assertSame(9, SportsSync::oddsToday()['used']);
        $this->assertSame(0, SportsSync::quota(true)['used']);
        DB::table('matches')->where('fixture_id', 42)->update(['fixture_id' => null, 'odds_event_id' => 'test-event', 'kickoff_at' => now()->subHours(2)]);
        DB::table('sports_usage')->where('period', $day)->update(['used' => 14]);
        $sync->run(true);
        $sync->run(true);
        $this->assertSame(16, SportsSync::oddsToday()['used']);
        $this->assertSame(2, SportsSync::quota(true)['used']);
        $this->travel(1)->minute();
        $this->assertSame(0, SportsSync::oddsToday()['used']);
        config(['betlab.providers.the_odds_api.monthly_quota' => 3]);
        $sync->run(true);
        $this->assertSame(0, SportsSync::oddsToday()['used']);
        $this->assertSame(2, SportsSync::quota(true)['used']);
    }

    public function test_navigation_filters_tickets_and_favorite_leagues(): void
    {
        $this->event(39, 'favorite', 100);
        $this->getJson('/api/v1/sports?view=next&favorites[]=39')->assertOk()->assertJsonPath('data.matches.0.league_id', 39);
        $this->getJson('/api/v1/sports?view=next&favorites[]=39&only_favorites=1')->assertOk()->assertJsonCount(1, 'data.matches');
        $quote = DB::table('odds_snapshots')->value('uuid');
        $this->submit($quote);
        $this->getJson('/api/v1/sync/pull')->assertOk()->assertJsonPath('data.ticket_totals.pending', 1);
        $this->getJson('/api/v1/tickets?state=pending')->assertOk()->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.potential_totals.0.currency', 'EUR')
            ->assertJsonPath('data.potential_totals.0.cents', '3200');
        $this->getJson('/api/v1/tickets?state=finished')->assertOk()->assertJsonPath('data.total', 0);
        $this->travel(3)->hours();
        $this->row['fixture']['status']['short'] = 'FT';
        $this->row['score']['fulltime'] = ['home' => 1, 'away' => 1];
        app(SportsSync::class)->run(true);
        $this->artisan('lab:settle')->assertSuccessful();
        $this->getJson('/api/v1/sync/pull')->assertOk()->assertJsonPath('data.ticket_totals.finished', 1);
        $this->getJson('/api/v1/tickets?state=finished')->assertOk()->assertJsonPath('data.total', 1);
        $this->getJson('/api/v1/tickets?state=pending')->assertOk()->assertJsonPath('data.total', 0)->assertJsonCount(0, 'data.potential_totals');
    }

    public function test_days_use_local_midnight_skip_gaps_and_respect_league(): void
    {
        $this->event(39, 'after-midnight', 780);
        $this->event(39, 'later', 4320);
        $this->event(39, 'outside', 10080);
        $today = now('Africa/Libreville')->startOfDay();
        $tomorrow = $today->copy()->addDay()->toDateString();
        $this->getJson('/api/v1/sports?view=next&league=39&first_day=1')->assertOk()
            ->assertJsonPath('data.selected_date', $tomorrow)->assertJsonCount(1, 'data.matches')
            ->assertJsonCount(2, 'data.days')->assertJsonPath('data.days.0.date', $tomorrow)
            ->assertJsonPath('data.days.1.date', $today->copy()->addDays(3)->toDateString());
        $this->getJson('/api/v1/sports?view=next&date='.$tomorrow)->assertOk()
            ->assertJsonCount(3, 'data.days')->assertJsonCount(1, 'data.matches');
    }

    public function test_estimates_are_playable_until_replaced_and_settle_on_actual_score(): void
    {
        $m = $this->event(39, 'virtual', 120);
        $store = app(VirtualOdds::class);
        $this->assertSame(1, $store->fill());
        $this->assertSame(0, $store->fill());
        $this->getJson('/api/v1/sports?view=next&league=2')->assertJsonPath('data.matches.0.odds.0.provider', 'API-Football · Book');
        $this->travel(30)->minutes();
        $offers = $this->getJson('/api/v1/sports?view=next&league=39')->assertOk()->json('data.matches.0.odds');
        $this->assertCount(21, $offers);
        foreach ($offers as $offer) {
            $this->assertSame('Estimation BETLAB', $offer['provider']);
            $this->assertGreaterThan(1, (float) $offer['odds']);
            app(Football::class)->verdict(1, 0, $offer['selection']);
        }
        $id = collect($offers)->firstWhere('selection', '1')['uuid'];
        $this->assertSame('validated', $this->submit($id)['ticket']['status']);
        app(FeedStore::class)->quotes($m, [['name' => 'Book', 'update' => now()->toIso8601String(), 'bets' => [['name' => 'Match Winner', 'values' => [['value' => 'Home', 'odd' => 1.9]]]]]]);
        $this->assertSame('odds_changed', $this->submit($id)['message']);
        $this->getJson('/api/v1/sports?view=next&league=39')->assertJsonCount(1, 'data.matches.0.odds')->assertJsonPath('data.matches.0.odds.0.provider', 'Book');
        $this->travel(4)->hours();
        $this->assertSame('expired', $this->submit($id)['status']);
        app(FeedStore::class)->event(['id' => 'virtual', 'sport_key' => 'soccer_epl', 'home_team' => $m->home, 'away_team' => $m->away,
            'commence_time' => gmdate('c', strtotime($m->kickoff_at)), 'completed' => true, 'scores' => [['name' => $m->home, 'score' => '1'], ['name' => $m->away, 'score' => '0']]], DB::table('sports_leagues')->find(39));
        $this->artisan('lab:settle')->assertSuccessful();
        $this->assertDatabaseHas('tickets', ['status' => 'won']);
        $this->assertSame('Estimation BETLAB', json_decode(DB::table('tickets')->value('selections'), true)[0]['provider']);
    }

    public function test_automatic_live_batch_is_atomic_budgeted_and_idempotent(): void
    {
        $headers = ['Idempotency-Key' => (string) Str::uuid()];
        $first = ['portfolio_id' => $this->wallet, 'instant' => false, 'training' => false, 'stake' => '4.00',
            'client_mutation_id' => (string) Str::uuid(), 'prediction_model' => 'market', 'selections' => [DB::table('odds_snapshots')->value('uuid')]];
        $second = array_replace($first, ['stake' => '6.00', 'client_mutation_id' => (string) Str::uuid(), 'selections' => [(string) Str::uuid()]]);
        $body = ['automatic' => ['goal' => 'coverage', 'budget' => '9.99'], 'mutations' => [$first, $second]];
        $this->postJson('/api/v1/sync', $body, $headers)->assertUnprocessable();
        $body['automatic']['budget'] = '10.00';
        $this->postJson('/api/v1/sync', $body, $headers)->assertUnprocessable();
        $this->assertDatabaseCount('tickets', 0);
        $this->assertDatabaseHas('portfolios', ['available_balance' => '100.00']);
        $m = $this->event(39, 'other', 60);
        app(VirtualOdds::class)->fill();
        $body['mutations'][1]['selections'] = [DB::table('odds_snapshots')->where('match_id', $m->id)->value('uuid')];
        foreach ([1, 2] as $attempt) {
            $this->postJson('/api/v1/sync', $body, $headers)->assertOk()->assertJsonPath('data.results.1.ticket.status', 'validated');
        }
        $this->assertDatabaseCount('tickets', 2);
        $this->assertDatabaseHas('portfolios', ['available_balance' => '90.00']);
        $this->assertSame('coverage', json_decode(DB::table('tickets')->value('selections'), true)[0]['automatic_goal']);
    }

    public function test_quota_and_changed_quotes(): void
    {
        $id = DB::table('odds_snapshots')->value('uuid');
        $this->travel(4)->minutes();
        app(SportsSync::class)->run(true);
        $this->assertSame('odds_changed', $this->submit($id)['message']);
        $this->assertDatabaseCount('odds_snapshots', 2);
        $used = SportsSync::quota()['used'];
        config(['betlab.providers.api_football.daily_quota' => $used]);
        app(SportsSync::class)->run(true);
        $this->assertSame($used, SportsSync::quota()['used']);
        $this->getJson('/api/v1/admin/sports')->assertForbidden();
        $this->postJson('/api/v1/admin/sports', ['league' => 2, 'enabled' => false])->assertForbidden();
    }
}
