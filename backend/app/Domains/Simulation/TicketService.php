<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Domains\Subscription\Services\EntitlementService;
use App\Models\User;
use App\Shared\Support\DecimalMath as D;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class TicketService
{
    public function __construct(private Ledger $ledger, private EntitlementService $plans, private Football $football, private TrainingArchive $archive) {}

    /** @param list<array<string,mixed>> $items */
    public function prepareArchive(array $items): void
    {
        $ids = [];
        foreach ($items as $item) {
            if (($item['training'] ?? false) === true && is_array($item['selections'] ?? null)) {
                foreach ($item['selections'] as $id) {
                    if (is_string($id)) {
                        $ids[] = $id;
                    }
                }
            }
        }
        $this->archive->load($ids);
    }

    /** @param array<string,mixed> $input */
    public function draft(User $u, array $input): string
    {
        $data = validator($input, ['portfolio_id' => 'required|uuid', 'stake' => ['required', 'string', 'regex:/^[0-9]{1,9}(\\.[0-9]{1,2})?$/', 'numeric', 'gt:0'], 'selections' => 'required|array|list|min:1|max:'.config('betlab.max_selections_per_ticket', 20), 'selections.*' => 'required|uuid|distinct'])->validate();
        $portfolio = Account::owned($u, 'portfolios')->where('uuid', $data['portfolio_id'])->firstOrFail();
        $uuid = (string) Str::uuid();
        DB::table('tickets')->insert(['uuid' => $uuid, 'portfolio_id' => $portfolio->id, 'user_id' => $u->id, 'status' => 'draft', 'stake' => $data['stake'], 'selections' => json_encode($data['selections']), 'created_at' => now(), 'updated_at' => now()]);

        return $uuid;
    }

    /**
     * @param  array<string,mixed>  $input
     * @param  array<string,array{home_score:int,away_score:int}>|null  $scores
     */
    public function validate(User $u, ?string $uuid, string $key, array $input = [], ?array &$scores = null, ?string $simulationId = null): object
    {
        return Account::locked($u, function () use ($u, $uuid, $key, $input, &$scores, $simulationId): object {
            $existing = Account::owned($u, 'tickets')->where('validation_key', $key)->first();
            if ($existing) {
                abort_if($uuid !== null && $existing->uuid !== $uuid, 409, 'Clé déjà utilisée');

                return $this->detail($u, $existing->uuid);
            }
            abort_unless($u->hasVerifiedEmail(), 403, 'Confirmez votre adresse e-mail');
            $uuid ??= $this->draft($u, $input);
            $ticket = Account::owned($u, 'tickets')->where('uuid', $uuid)->lockForUpdate()->firstOrFail();
            abort_if($ticket->status !== 'draft', 409, 'Ticket déjà validé');
            $this->plans->assertQuota($u, 'max_monthly_simulations', Account::owned($u, 'tickets')->where('validated_at', '>=', now()->startOfMonth())->count());
            $ids = json_decode($ticket->selections, true);
            if (count($ids) > 1 && $scores === null) {
                $this->plans->assertFeature($u, 'combined_tickets_enabled');
            }
            $training = $scores !== null && ($input['training'] ?? false) === true;
            if ($training) {
                $locked = $this->archive->resolve($ids);
            } else {
                $quotes = DB::table('odds_snapshots')->whereIn('uuid', $ids)->orderBy('match_id')->get();
                abort_if(count($ids) !== $quotes->count() || $quotes->unique('match_id')->count() !== count($ids), 422, 'Sélections incompatibles');
                $locked = [];
                foreach ($quotes as $quote) {
                    $m = DB::table('matches')->where('id', $quote->match_id)->lockForUpdate()->firstOrFail();
                    abort_if($m->result_at || $m->kickoff_at <= now()->toDateTimeString(), 409, 'expired');
                    abort_if(isset($input['automatic_goal']) && ($m->data_origin !== 'live_provider' || ! $m->league_id), 422, 'Rencontre hors actualité.');
                    if ($m->data_origin === 'live_provider') {
                        abort_if($scores !== null, 422, 'Résultat officiel requis');
                        if ($m->league_id) {
                            abort_if($m->phase !== 'NS' || ! DB::table('sports_leagues')->where('id', $m->league_id)->where('enabled', true)->exists(), 409, 'expired');
                        }
                    }
                    abort_if(app()->isProduction() && $m->data_origin === 'synthetic_dev', 422);
                    $latest = DB::table('odds_snapshots')->where('match_id', $m->id)->where('selection', $quote->selection)->where('captured_at', '<=', now())->orderByDesc('captured_at')->lockForUpdate()->first();
                    abort_if(! Fixtures::usable($m, $quote) || $latest?->id !== $quote->id, 409, 'odds_changed');
                    $locked[] = ['match_id' => $m->uuid, 'label' => $m->home.' – '.$m->away, 'selection' => $quote->selection, 'odds_snapshot_id' => $quote->uuid, 'provider' => $quote->provider, 'source_at' => $quote->source_at, 'locked_odds' => D::normalize((string) $quote->odds, 4), 'kickoff_at' => $m->kickoff_at];
                }
                if ($scores !== null) {
                    foreach ($locked as $index => $leg) {
                        $score = $scores[$leg['match_id']] ??= $this->football->simulate();
                        $locked[$index]['simulated_score'] = $score;
                        $locked[$index]['verdict'] = $this->football->verdict($score['home_score'], $score['away_score'], $leg['selection']);
                    }
                }
            }
            if (isset($input['prediction_model'])) {
                $models = ['market', 'form', 'hybrid', 'auto', 'meta'];
                foreach ([
                    'dynamic' => [0, 8], 'v15' => [0, 3], 'method' => [1, 20],
                    'market' => [0, 4], 'adaptive' => [0, 4], 'v11' => [0, 2],
                    'v12' => [0, 5], 'last' => [1, 4], 'v13' => [1, 6],
                    'gap' => [0, 13], 'algorithm' => [0, 9], 'profile' => [1, 3],
                    'experimental' => [0, 10],
                ] as $family => [$first, $last]) {
                    foreach (range($first, $last) as $index) {
                        $models[] = $family.'-'.$index;
                    }
                }
                $model = validator($input, ['prediction_model' => ['string', 'in:'.implode(',', $models)]])->validate()['prediction_model'];
                foreach ($locked as $index => $leg) {
                    $locked[$index]['prediction_model'] = $model;
                    if (isset($input['automatic_goal'])) {
                        $locked[$index]['automatic_goal'] = $input['automatic_goal'];
                    }
                }
            }
            $total = '1';
            foreach ($locked as $leg) {
                $total = bcmul($total, $leg['locked_odds'], 4 * count($ids));
            }
            $total = D::normalize($total, 4);
            abort_if(D::comp($total, '999999.9999') > 0 || D::comp(D::mul((string) $ticket->stake, $total), '9999999999999.99') > 0, 422, 'Gain potentiel trop élevé');
            $this->ledger->post($ticket->portfolio_id, 'stake_lock', '-'.$ticket->stake, $ticket->id);
            abort_if(! $training && min(array_column($locked, 'kickoff_at')) <= now()->toDateTimeString(), 409, 'expired');
            DB::table('tickets')->where('id', $ticket->id)->update(['status' => 'validated', 'total_odds' => $total, 'selections' => json_encode($locked), 'validation_key' => $key, 'simulation_id' => $simulationId, 'validated_at' => now(), 'updated_at' => now()]);

            return $this->detail($u, $uuid);
        });
    }

    public function detail(User $u, string $uuid): object
    {
        return $this->list($u)->where('tickets.uuid', $uuid)->firstOrFail();
    }

    public function list(User $u): Builder
    {
        return DB::table('tickets')->join('portfolios as p', 'p.id', '=', 'tickets.portfolio_id')->leftJoin('ticket_settlements as s', 's.ticket_id', '=', 'tickets.id')->where('tickets.user_id', $u->id)->select('tickets.uuid', 'tickets.simulation_id', 'p.uuid as portfolio_id', 'p.currency', 'p.name as portfolio_name', 'tickets.status', 'stake', 'total_odds', 'selections', 'validated_at', 's.payout', 'tickets.created_at')->orderByDesc('tickets.id');
    }

    public function settle(int $id, ?User $cancelBy = null): void
    {
        DB::transaction(function () use ($id, $cancelBy): void {
            $t = DB::table('tickets')->where('id', $id)->lockForUpdate()->firstOrFail();
            if ($cancelBy) {
                abort_unless($cancelBy->id === $t->user_id && $t->status === 'validated', 409);
            }
            if ($t->status !== 'validated') {
                return;
            }
            $legs = json_decode($t->selections, true);
            $pending = false;
            $lost = false;
            $total = '1';
            foreach ($legs as $leg) {
                $m = isset($leg['training']) ? null : DB::table('matches')->where('uuid', $leg['match_id'])->lockForUpdate()->firstOrFail();
                if ($cancelBy) {
                    abort_if(! $m || ($m->league_id && $m->phase !== 'NS') || $m->result_at || $m->kickoff_at <= now()->toDateTimeString(), 409);

                    continue;
                }
                $result = $leg['verdict'] ?? $this->football->evaluate($m, $leg['selection']);
                if ($result === 'lost') {
                    $lost = true;
                    break;
                }
                if ($result === 'pending') {
                    $pending = true;
                }
                $factor = $this->football->payoutFactor($result, $leg['locked_odds']);
                $total = bcmul($total, $factor, 5 * count($legs));
            }
            if (! $lost && $pending) {
                return;
            }
            $payout = $lost ? '0.00' : D::mul((string) $t->stake, D::normalize($total, 4));
            $net = D::comp($payout, (string) $t->stake);
            $status = match (true) {
                $cancelBy !== null => 'cancelled',
                $net < 0 => 'lost',
                $net > 0 => 'won',
                default => 'refunded',
            };
            $type = match ($status) {
                'won' => 'virtual_win','lost' => 'virtual_loss',default => 'virtual_refund'
            };
            $this->ledger->post($t->portfolio_id, $type, $payout, $id);
            DB::table('ticket_settlements')->insert(['ticket_id' => $id, 'version' => 1, 'status' => $status, 'payout' => $payout, 'created_at' => now()]);
            DB::table('tickets')->where('id', $id)->update(['status' => $status, 'updated_at' => now()]);
        }, 3);
    }
}
