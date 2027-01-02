<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Domains\Backtesting\Metrics;
use App\Domains\Sports\SportsSync;
use App\Domains\Subscription\Exceptions\EntitlementException;
use App\Domains\Subscription\Services\EntitlementService;
use App\Models\User;
use App\Shared\Http\ApiResponse as Api;
use App\Shared\Support\DecimalMath;
use Illuminate\Database\RecordNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

final class LabController
{
    public function __construct(private Ledger $ledger, private TicketService $tickets, private Fixtures $fixtures, private EntitlementService $plans) {}

    public function matches(): JsonResponse
    {
        return Api::success($this->fixtures->upcoming());
    }

    /** @return list<object> */
    private function portfolios(User $user): array
    {
        return Account::owned($user, 'portfolios')->orderBy('id')->get(['uuid', 'name', 'currency', 'initial_capital', 'available_balance'])->all();
    }

    public function index(Request $r): JsonResponse
    {
        return Api::success($this->portfolios($r->user()));
    }

    public function portfolio(Request $r, string $uuid): JsonResponse
    {
        $p = Account::owned($r->user(), 'portfolios')->where('uuid', $uuid)->firstOrFail();
        $bets = DB::table('tickets as t')->join('ticket_settlements as s', 's.ticket_id', '=', 't.id')
            ->where('t.portfolio_id', $p->id)->orderBy('s.id')->get(['s.status', 's.payout', 't.stake'])
            ->map(fn (object $bet) => ['status' => $bet->status, 'stake' => (string) $bet->stake, 'payout' => (string) $bet->payout])->all();
        unset($p->id,$p->user_id);

        return Api::success(['portfolio' => $p, 'metrics' => Metrics::summarize($bets, (string) $p->initial_capital)]);
    }

    public function preview(Request $r): JsonResponse
    {
        $values = $r->validate(Staking::rules() + ['portfolio_id' => 'required|uuid', 'odds' => ['required', 'string', 'regex:/^\d{1,6}(\.\d{1,4})?$/', 'numeric', 'gt:1']]);
        $p = Account::owned($r->user(), 'portfolios')->where('uuid', $values['portfolio_id'])->firstOrFail();
        $balance = (string) $p->available_balance;

        return Api::success(['method' => $values['method'], 'available_balance' => $balance, 'suggested_stake' => Staking::calculate($values, $balance, $values['odds'])]);
    }

    public function create(Request $r): JsonResponse
    {
        $data = $r->validate(['name' => 'required|string|max:80', 'currency' => 'required|in:EUR,USD,XAF', 'initial_capital' => ['required', 'string', 'regex:/^\d{1,9}(\.\d{1,2})?$/', 'numeric', 'gt:0', 'max:100000000']]);
        $u = $r->user();

        return Account::locked($u, function () use ($data, $u): JsonResponse {
            abort_if(Account::owned($u, 'portfolios')->exists(), 409, 'Un portefeuille existe déjà.');
            $uuid = (string) Str::uuid();
            $id = DB::table('portfolios')->insertGetId($data + ['uuid' => $uuid, 'user_id' => $u->id]);
            $this->ledger->post($id, 'initial_capital', $data['initial_capital']);

            return Api::success(['uuid' => $uuid] + $data, 201);
        });
    }

    public function setBalance(Request $r): JsonResponse
    {
        $data = $r->validate([
            'amount' => ['required', 'string', 'regex:/^\d{1,9}(\.\d{1,2})?$/', 'numeric', 'gte:0', 'max:100000000'],
            'currency' => 'required|in:EUR,USD,XAF',
        ]);
        $user = $r->user();
        $key = Account::key($r);

        return Account::locked($user, function () use ($user, $data, $key): JsonResponse {
            $wallet = Account::owned($user, 'portfolios')->orderBy('id')->lockForUpdate()->first();
            if (! $wallet) {
                $id = DB::table('portfolios')->insertGetId([
                    'uuid' => Str::uuid(), 'user_id' => $user->id, 'name' => 'Principal',
                    'currency' => $data['currency'], 'initial_capital' => $data['amount'],
                ]);
            } else {
                abort_if($wallet->currency !== $data['currency'], 422, 'Devise incorrecte.');
                $id = $wallet->id;
            }

            $previous = DB::table('portfolio_transactions')->where('uuid', $key)->first();
            if ($previous) {
                abort_unless($previous->portfolio_id === $id && in_array($previous->type, ['initial_capital', 'admin_adjustment'], true)
                    && DecimalMath::comp((string) $previous->balance_after, $data['amount']) === 0, 409);
            } else {
                $difference = DecimalMath::sub($data['amount'], (string) ($wallet->available_balance ?? '0'));
                if (! $wallet || DecimalMath::comp($difference, '0') !== 0) {
                    $this->ledger->post($id, $wallet ? 'admin_adjustment' : 'initial_capital', $difference, transactionUuid: $key);
                }
            }

            return Api::success(['balance' => DB::table('portfolios')->where('id', $id)->value('available_balance')]);
        });
    }

    public function transactions(Request $r, string $uuid): JsonResponse
    {
        $p = Account::owned($r->user(), 'portfolios')->where('uuid', $uuid)->firstOrFail();

        $range = $r->validate([
            'from' => 'sometimes|date_format:Y-m-d H:i:s',
            'until' => 'sometimes|date_format:Y-m-d H:i:s',
            'page' => 'sometimes|integer|min:1',
        ]);
        $entries = DB::table('portfolio_transactions as entry')
            ->leftJoin('tickets as ticket', 'ticket.id', '=', 'entry.ticket_id')
            ->where('entry.portfolio_id', $p->id);
        if (isset($range['from'])) {
            $entries->where('entry.created_at', '>=', $range['from']);
        }
        if (isset($range['until'])) {
            $entries->where('entry.created_at', '<', $range['until']);
        }

        return Api::success($entries->orderByDesc('entry.id')->paginate(50, [
            'entry.uuid', 'entry.type', 'entry.amount', 'entry.balance_after', 'entry.created_at', 'ticket.uuid as ticket_uuid',
        ]));
    }

    public function competitions(TrainingArchive $archive): JsonResponse
    {
        return Api::success($archive->competitions());
    }

    public function trainingDates(TrainingArchive $archive): JsonResponse
    {
        return Api::success(array_keys($archive->calendar()));
    }

    public function modelTest(Request $request, TrainingArchive $archive): JsonResponse
    {
        $amount = ['string', 'regex:/^[0-9]{1,9}(\.[0-9]{1,2})?$/D', 'numeric', 'gt:0'];
        $data = $request->validate([
            'stake' => ['required_without:stakes', 'prohibits:stakes', ...$amount],
            'stakes' => 'required_without:stake|array|list|min:1|max:50',
            'stakes.*' => ['required', ...$amount],
            'tickets' => 'required|array|list|min:1|max:50',
            'tickets.*' => 'required|array|list|min:1|max:'.config('betlab.max_selections_per_ticket', 20),
            'tickets.*.*' => 'required|uuid',
        ]);

        $stakes = $data['stakes'] ?? array_fill(0, count($data['tickets']), $data['stake']);
        abort_unless(count($stakes) === count($data['tickets']), 422, 'Une mise par ticket est requise.');

        return Api::success($archive->testTickets($data['tickets'], $stakes))
            ->header('Cache-Control', 'private, no-store');
    }

    public function modelHistory(Request $request, TrainingArchive $archive): JsonResponse
    {
        $filters = $request->validate(['before' => 'required|date_format:Y-m-d']);

        return Api::success($archive->modelHistory($filters['before']));
    }

    public function training(Request $r, TrainingArchive $archive): JsonResponse
    {
        if ($r->has('date')) {
            $filters = $r->validate(['date' => 'required|date_format:Y-m-d']);

            return Api::success($archive->onDate($filters['date']));
        }

        $filters = $r->validate(['competition' => 'required|string|max:60', 'season' => 'required|string|max:9', 'day' => 'sometimes|integer']);
        $fixtures = $archive->fixtures($filters['competition'], $filters['season']);
        if (! isset($filters['day'])) {
            return Api::success($fixtures);
        }

        $days = [];
        $matches = [];
        foreach ($fixtures as $fixture) {
            $day = $fixture['day'];
            $days[$day] ??= [
                'day' => $day,
                'label' => isset($fixture['round_label']) ? explode(' · Groupe ', $fixture['round_label'])[0]
                    : (! empty($fixture['playoff']) ? 'Barrage de maintien' : 'Journée '.$day),
            ];
            if ($day === (int) $filters['day']) {
                $matches[] = $fixture;
            }
        }
        ksort($days);

        return Api::success(['days' => array_values($days), 'total' => count($fixtures), 'matches' => $matches]);
    }

    public function history(Request $r): JsonResponse
    {
        $range = $r->validate([
            'from' => 'sometimes|date_format:Y-m-d H:i:s',
            'until' => 'sometimes|date_format:Y-m-d H:i:s',
            'page' => 'sometimes|integer|min:1',
            'state' => 'sometimes|in:pending,finished,cancelled',
            'simulation_id' => $r->input('simulation_id') === 'unassigned' ? 'in:unassigned' : 'sometimes|uuid',
        ]);
        $tickets = $this->tickets->list($r->user());
        if (($range['state'] ?? null) === 'pending') {
            $tickets->where('tickets.status', 'validated');
        } elseif (($range['state'] ?? null) === 'finished') {
            $tickets->whereIn('tickets.status', ['won', 'lost', 'refunded']);
        } elseif (($range['state'] ?? null) === 'cancelled') {
            $tickets->where('tickets.status', 'cancelled');
        }
        if (isset($range['from'])) {
            $tickets->where('tickets.created_at', '>=', $range['from']);
        }
        if (isset($range['until'])) {
            $tickets->where('tickets.created_at', '<', $range['until']);
        }

        $simulations = (clone $tickets)->reorder()
            ->select('tickets.simulation_id')
            ->selectRaw('MIN(tickets.created_at) AS started_at, COUNT(*) AS ticket_count')
            ->groupBy('tickets.simulation_id')
            ->orderByDesc('started_at')
            ->orderByRaw('MAX(tickets.id) DESC')
            ->get();

        if (($range['simulation_id'] ?? null) === 'unassigned') {
            $tickets->whereNull('tickets.simulation_id');
        } elseif (isset($range['simulation_id'])) {
            $tickets->where('tickets.simulation_id', $range['simulation_id']);
        }

        $potential = [];
        if (($range['state'] ?? null) === 'pending') {
            // Round each ticket to cents before summing across all filtered pages.
            $potential = (clone $tickets)->reorder()->select('p.currency')
                ->selectRaw('CAST(SUM(ROUND(tickets.stake * tickets.total_odds * 100, 0)) AS CHAR) AS cents')
                ->groupBy('p.currency')->orderBy('p.currency')->get();
        }

        $page = $tickets->paginate(25);
        $this->decorate($page->items());

        return Api::success($page->toArray() + ['simulations' => $simulations, 'potential_totals' => $potential]);
    }

    public function show(Request $r, string $uuid): JsonResponse
    {
        $ticket = $this->tickets->detail($r->user(), $uuid);
        $this->decorate([$ticket]);

        return Api::success($ticket);
    }

    private function decorate(array $tickets): void
    {
        $legs = [];
        $ids = [];
        foreach ($tickets as $i => $ticket) {
            $legs[$i] = json_decode($ticket->selections, true);
            foreach ($legs[$i] as $leg) {
                if (isset($leg['match_id']) && ! isset($leg['verdict'])) {
                    $ids[] = $leg['match_id'];
                }
            }
        }
        if (! $ids) {
            return;
        }
        $matches = DB::table('matches')->whereIn('uuid', $ids)->where('data_origin', 'live_provider')->get()->keyBy('uuid');
        $times = SportsSync::scoreTimes($matches);
        $football = new Football;
        foreach ($tickets as $i => $ticket) {
            $estimated = null;
            $unknown = false;
            foreach ($legs[$i] as $j => $leg) {
                $m = $matches->get($leg['match_id'] ?? '');
                if (! $m || isset($leg['verdict'])) {
                    continue;
                }
                if ($ticket->status === 'validated' && ! $m->result_at) {
                    if (isset($times[$m->uuid])) {
                        $estimated = max($estimated, $times[$m->uuid]);
                    } else {
                        $unknown = true;
                    }
                }
                $legs[$i][$j]['kickoff_at'] = $m->kickoff_at;
                $legs[$i][$j]['verdict'] = $football->evaluate($m, $leg['selection']);
                if (! $m->void && isset($m->home_score,$m->away_score) && $m->result_at) {
                    $legs[$i][$j]['actual_score'] = ['home_score' => $m->home_score, 'away_score' => $m->away_score];
                } elseif (! $m->result_at && isset($m->live_home,$m->live_away)) {
                    $legs[$i][$j]['live_score'] = ['home_score' => $m->live_home, 'away_score' => $m->live_away];
                }
            }
            if ($estimated && ! $unknown) {
                $ticket->estimated_result_at = $estimated;
            }
            $ticket->selections = json_encode($legs[$i]);
        }
    }

    public function draft(Request $r): JsonResponse
    {
        return Api::success(['uuid' => $this->tickets->draft($r->user(), $r->all())], 201);
    }

    public function confirm(Request $r, string $uuid): JsonResponse
    {
        return Api::success($this->tickets->validate($r->user(), $uuid, Account::key($r)));
    }

    public function cancel(Request $r, string $uuid): JsonResponse
    {
        $t = Account::owned($r->user(), 'tickets')->where('uuid', $uuid)->firstOrFail();
        $this->tickets->settle($t->id, $r->user());

        return $this->show($r, $uuid);
    }

    public function pull(Request $r): JsonResponse
    {
        $u = $r->user();

        $totals = Account::owned($u, 'tickets')->whereNotNull('validated_at')
            ->selectRaw("COUNT(CASE WHEN status = 'validated' THEN 1 END) AS pending, COUNT(CASE WHEN status IN ('won','lost','refunded') THEN 1 END) AS finished")->first();
        $latest = $this->tickets->list($u)->limit(50)->get();
        $this->decorate($latest->all());

        return Api::success(['portfolios' => $this->portfolios($u), 'ticket_totals' => $totals, 'tickets' => $latest, 'matches' => $this->fixtures->upcoming(), 'verified' => (bool) $u->email_verified_at, 'features' => $this->plans->getFeatureMap($u), 'strategies' => Account::owned($u, 'strategies')->get(['uuid', 'name', 'rules']), 'backtests' => Account::owned($u, 'backtests')->latest('id')->limit(20)->get(['uuid', 'status', 'created_at'])]);
    }

    public function sync(Request $r): JsonResponse
    {
        Account::key($r);
        $items = $r->validate(['mutations' => 'required|array|list|min:1|max:50', 'mutations.*.client_mutation_id' => 'required|uuid|distinct'])['mutations'];

        if ($r->has('automatic')) {
            $plan = $r->validate([
                'automatic' => 'required|array:goal,budget',
                'automatic.goal' => 'required|in:auto,v2,safety,capital,positive,steady,coverage,gain,protect,profit',
                'automatic.budget' => ['required', 'string', 'regex:/^[0-9]{1,9}\.[0-9]{2}$/D', 'numeric', 'gt:0'],
                'mutations.*.stake' => ['required', 'string', 'regex:/^[0-9]{1,9}\.[0-9]{2}$/D', 'numeric', 'gt:0'],
                'mutations.*.portfolio_id' => 'required|uuid',
                'mutations.*.prediction_model' => 'required|string',
                'mutations.*.training' => 'required|declined',
                'mutations.*.instant' => 'required|declined',
            ]);
            $total = '0.00';
            foreach ($plan['mutations'] as $row) {
                abort_if($row['portfolio_id'] !== $plan['mutations'][0]['portfolio_id'], 422, 'Portefeuille incohérent.');
                $total = DecimalMath::add($total, $row['stake']);
            }
            abort_if(DecimalMath::comp($total, $plan['automatic']['budget']) > 0, 422, 'Budget total dépassé.');
        }
        $this->tickets->prepareArchive($r->input('mutations'));

        return Account::locked($r->user(), function () use ($r, $items): JsonResponse {
            $out = [];
            $simulationId = (string) Str::uuid();
            $scores = [];
            $pending = [];
            foreach ($items as $i => $item) {
                $key = $item['client_mutation_id'];
                try {
                    $input = $r->input("mutations.$i");
                    $input['automatic_goal'] = $r->input('automatic.goal');
                    if (($input['instant'] ?? false) === true) {
                        $ticket = $this->tickets->validate($r->user(), null, $key, $input, $scores, $simulationId);
                        if ($ticket->status === 'validated' && isset(json_decode($ticket->selections, true)[0]['verdict'])) {
                            $pending[$i] = $ticket->uuid;
                        }
                    } else {
                        $ticket = $this->tickets->validate($r->user(), null, $key, $input, simulationId: $simulationId);
                    }
                    $out[] = ['client_mutation_id' => $key, 'status' => 'accepted', 'ticket' => $ticket];
                } catch (ValidationException|EntitlementException|HttpException|RecordNotFoundException $e) {
                    // Keep automatic batches atomic if a quote expires or a plan limit is reached.
                    if ($r->has('automatic')) {
                        throw $e;
                    }
                    $out[] = ['client_mutation_id' => $key, 'status' => $e->getMessage() === 'expired' ? 'expired' : 'rejected', 'message' => $e instanceof RecordNotFoundException ? 'Portefeuille introuvable' : $e->getMessage()];
                }
            }

            foreach ($pending as $i => $uuid) {
                $id = Account::owned($r->user(), 'tickets')->where('uuid', $uuid)->value('id');
                $this->tickets->settle($id);
                $out[$i]['ticket'] = $this->tickets->detail($r->user(), $uuid);
            }

            return Api::success(['results' => $out]);
        });
    }

    public function send(Request $r): JsonResponse
    {
        if (! $r->user()->hasVerifiedEmail()) {
            $r->user()->sendEmailVerificationNotification();
        }

        return Api::success(['sent' => true]);
    }

    public function verify(string $id, string $hash): JsonResponse
    {
        $u = User::findOrFail($id);
        abort_unless(hash_equals(sha1($u->getEmailForVerification()), $hash), 403);
        if (! $u->hasVerifiedEmail()) {
            $u->markEmailAsVerified();
        }

        return Api::success(['message' => 'Adresse confirmée. Retournez dans BETLAB et actualisez.']);
    }
}
