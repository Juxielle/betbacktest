<?php

declare(strict_types=1);

namespace App\Domains\Administration;

use App\Domains\Gamification\PlatformNotification;
use App\Domains\Identity\Enums\UserStatus;
use App\Domains\Simulation\Ledger;
use App\Domains\Subscription\Enums\BillingCycle;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Models\PlanFeature;
use App\Domains\Subscription\Models\Subscription;
use App\Models\User;
use App\Shared\Http\ApiResponse as Api;
use App\Shared\Support\DecimalMath as D;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class AdminController
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly Ledger $ledger,
    ) {}

    public function dashboard(): JsonResponse
    {
        $totalUsers = User::query()->count();
        $activeUsers30d = User::query()->where('last_login_at', '>=', now()->utc()->subDays(30))->count();

        $activeSubs = Subscription::query()
            ->with('plan')
            ->whereIn('status', [SubscriptionStatus::ACTIVE->value, SubscriptionStatus::TRIALING->value])
            ->get();

        $paidCount = 0;
        $mrr = '0.00';
        $planDistribution = [];

        foreach ($activeSubs as $sub) {
            $plan = $sub->plan;
            if ($plan === null) {
                continue;
            }
            $planDistribution[$plan->slug] = ($planDistribution[$plan->slug] ?? 0) + 1;

            if ($plan->slug !== 'free') {
                $paidCount++;
                $monthlyEquivalent = $sub->billing_cycle === BillingCycle::YEARLY
                    ? D::div((string) $plan->price_yearly, '12', 2)
                    : D::normalize((string) $plan->price_monthly);
                $mrr = D::add($mrr, $monthlyEquivalent);
            }
        }

        $arr = D::mul($mrr, '12');
        $cancelledCount = Subscription::query()->where('status', SubscriptionStatus::CANCELLED->value)->count();
        $totalEverPaid = $paidCount + $cancelledCount;

        $conversionRate = $totalUsers > 0
            ? D::div(bcmul((string) $paidCount, '100', 8), (string) $totalUsers, 2)
            : '0.00';
        $churnRate = $totalEverPaid > 0
            ? D::div(bcmul((string) $cancelledCount, '100', 8), (string) $totalEverPaid, 2)
            : '0.00';

        $backtestsTotal = DB::table('backtests')->count();
        $backtestsMonth = DB::table('backtests')->where('created_at', '>=', now()->utc()->startOfMonth())->count();
        $ticketsTotal = DB::table('tickets')->count();
        $estimatedProviderCost = (string) (DB::table('system_settings')
            ->where('key', 'providers.estimated_monthly_cost_eur')
            ->value('value') ?? '0.00');

        return Api::success([
            'users_registered' => $totalUsers,
            'users_active_30d' => $activeUsers30d,
            'paid_subscribers' => $paidCount,
            'plan_distribution' => $planDistribution,
            'mrr_eur' => $mrr,
            'arr_eur' => $arr,
            'conversion_rate_pct' => $conversionRate,
            'churn_rate_pct' => $churnRate,
            'backtests_total' => $backtestsTotal,
            'backtests_this_month' => $backtestsMonth,
            'tickets_total' => $ticketsTotal,
            'estimated_provider_monthly_cost_eur' => D::normalize($estimatedProviderCost),
        ]);
    }

    public function users(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $query = User::query()->with(['roles:id,slug,name', 'subscriptions.plan:id,slug,name'])->orderByDesc('id');

        if ($search !== '') {
            $query->where(static function ($q) use ($search): void {
                $q->where('name', 'like', '%'.$search.'%')
                    ->orWhere('email', 'like', '%'.$search.'%');
            });
        }

        $users = $query->limit(100)->get()->map(static function (User $u): array {
            $plan = $u->effectivePlan();

            return [
                'uuid' => $u->uuid,
                'name' => $u->name,
                'email' => $u->email,
                'status' => $u->status->value,
                'roles' => $u->roles->pluck('slug')->all(),
                'plan' => $plan !== null ? $plan->slug : 'free',
                'last_login_at' => $u->last_login_at?->utc()->toIso8601String(),
                'created_at' => $u->created_at?->utc()->toIso8601String(),
            ];
        })->all();

        return Api::success($users);
    }

    public function updateUserStatus(Request $request, string $uuid): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var array{status: string, reason: string} $data */
        $data = $request->validate([
            'status' => ['required', Rule::enum(UserStatus::class)],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        $target = User::query()->where('uuid', $uuid)->first();
        if ($target === null) {
            return Api::error('USER_NOT_FOUND', 'User not found.', 404);
        }

        if ($target->isSuperAdmin() && ! $actor->isSuperAdmin()) {
            return Api::error('FORBIDDEN_PRIVILEGE_ESCALATION', 'Cannot modify a super_admin account.', 403);
        }

        $before = ['status' => $target->status->value];
        $target->forceFill(['status' => UserStatus::from($data['status'])])->save();

        $auditUuid = $this->audit->log(
            actor: $actor,
            action: 'admin.user.status_updated',
            targetType: 'user',
            targetId: $target->uuid,
            reason: $data['reason'],
            before: $before,
            after: ['status' => $data['status']],
        );

        return Api::success([
            'uuid' => $target->uuid,
            'status' => $target->status->value,
            'audit_uuid' => $auditUuid,
        ]);
    }

    public function plans(): JsonResponse
    {
        $plans = Plan::query()->with('features')->orderBy('sort_order')->get()->map(static fn (Plan $p): array => [
            'uuid' => $p->uuid,
            'slug' => $p->slug,
            'name' => $p->name,
            'price_monthly' => (string) $p->price_monthly,
            'price_yearly' => (string) $p->price_yearly,
            'currency' => $p->currency,
            'trial_days' => $p->trial_days,
            'is_active' => $p->is_active,
            'features' => $p->features->map(static fn (PlanFeature $f): array => [
                'feature_key' => $f->feature_key,
                'feature_type' => $f->feature_type,
                'value' => $f->value,
                'description' => $f->description,
            ])->all(),
        ])->all();

        return Api::success($plans);
    }

    public function updatePlan(Request $request, string $slug): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $plan = Plan::query()->with('features')->where('slug', $slug)->first();
        if ($plan === null) {
            return Api::error('PLAN_NOT_FOUND', 'Plan not found.', 404);
        }

        /** @var array{price_monthly?: string, price_yearly?: string, trial_days?: int, is_active?: bool, features?: array<string, string|int|bool>} $data */
        $data = $request->validate([
            'price_monthly' => ['sometimes', 'string', 'regex:/^\d{1,9}(\.\d{1,2})?$/'],
            'price_yearly' => ['sometimes', 'string', 'regex:/^\d{1,9}(\.\d{1,2})?$/'],
            'trial_days' => ['sometimes', 'integer', 'min:0', 'max:90'],
            'is_active' => ['sometimes', 'boolean'],
            'features' => ['sometimes', 'array'],
        ]);

        $before = [
            'price_monthly' => (string) $plan->price_monthly,
            'price_yearly' => (string) $plan->price_yearly,
            'features' => $plan->featureMap(),
        ];

        DB::transaction(function () use ($plan, $data): void {
            $plan->fill(array_intersect_key($data, array_flip(['price_monthly', 'price_yearly', 'trial_days', 'is_active'])))->save();

            if (isset($data['features'])) {
                foreach ($data['features'] as $key => $val) {
                    $stringVal = is_bool($val) ? ($val ? 'true' : 'false') : (string) $val;
                    PlanFeature::query()
                        ->where('plan_id', $plan->id)
                        ->where('feature_key', (string) $key)
                        ->update(['value' => $stringVal]);
                }
            }
        });

        $plan->refresh()->load('features');
        $auditUuid = $this->audit->log(
            actor: $actor,
            action: 'admin.plan.updated',
            targetType: 'plan',
            targetId: $plan->slug,
            reason: 'Configuration dynamique de l\'offre',
            before: $before,
            after: [
                'price_monthly' => (string) $plan->price_monthly,
                'price_yearly' => (string) $plan->price_yearly,
                'features' => $plan->featureMap(),
            ],
        );

        return Api::success([
            'slug' => $plan->slug,
            'price_monthly' => (string) $plan->price_monthly,
            'price_yearly' => (string) $plan->price_yearly,
            'features' => $plan->featureMap(),
            'audit_uuid' => $auditUuid,
        ]);
    }

    public function resettleTicket(Request $request, string $uuid): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var array{status: string, payout: string, reason: string} $data */
        $data = $request->validate([
            'status' => ['required', Rule::in(['won', 'lost', 'refunded'])],
            'payout' => ['required', 'string', 'regex:/^\d{1,9}(\.\d{1,2})?$/'],
            'reason' => ['required', 'string', 'min:10', 'max:500'],
        ]);

        $ticket = DB::table('tickets')->where('uuid', $uuid)->first();
        if ($ticket === null) {
            return Api::error('TICKET_NOT_FOUND', 'Ticket not found.', 404);
        }

        $result = DB::transaction(function () use ($actor, $ticket, $data): array {
            $latest = DB::table('ticket_settlements')
                ->where('ticket_id', $ticket->id)
                ->orderByDesc('version')
                ->first();

            $prevVersion = $latest !== null ? (int) $latest->version : 0;
            $prevPayout = $latest !== null ? D::normalize((string) $latest->payout) : '0.00';
            $newPayout = D::normalize($data['payout']);
            $delta = D::sub($newPayout, $prevPayout);

            $nextVersion = $prevVersion + 1;
            DB::table('ticket_settlements')->insert([
                'ticket_id' => $ticket->id,
                'version' => $nextVersion,
                'status' => $data['status'],
                'payout' => $newPayout,
                'created_at' => now()->utc(),
            ]);

            if (D::comp($delta, '0.00') !== 0) {
                $this->ledger->post((int) $ticket->portfolio_id, 'admin_adjustment', $delta);
            }

            DB::table('tickets')->where('id', $ticket->id)->update([
                'status' => $data['status'],
                'updated_at' => now()->utc(),
            ]);

            $auditUuid = $this->audit->log(
                actor: $actor,
                action: 'admin.ticket.resettled',
                targetType: 'ticket',
                targetId: (string) $ticket->uuid,
                reason: $data['reason'],
                before: ['status' => (string) $ticket->status, 'payout' => $prevPayout, 'version' => $prevVersion],
                after: ['status' => $data['status'], 'payout' => $newPayout, 'version' => $nextVersion, 'delta' => $delta],
            );

            $owner = User::query()->find($ticket->user_id);
            $owner?->notify(new PlatformNotification(
                category: 'settlement',
                title: 'Correction administrative d\'un ticket virtuel',
                body: 'Votre ticket '.$ticket->uuid.' a été re-réglé ('.$data['status'].', ajustement '.$delta.'). Motif : '.$data['reason'],
                meta: ['ticket_uuid' => (string) $ticket->uuid, 'audit_uuid' => $auditUuid],
            ));

            return [
                'ticket_uuid' => (string) $ticket->uuid,
                'version' => $nextVersion,
                'status' => $data['status'],
                'payout' => $newPayout,
                'ledger_delta' => $delta,
                'audit_uuid' => $auditUuid,
            ];
        });

        return Api::success($result);
    }

    public function auditLogs(): JsonResponse
    {
        $logs = DB::table('audit_logs as a')
            ->leftJoin('users as u', 'u.id', '=', 'a.actor_id')
            ->orderByDesc('a.id')
            ->limit(100)
            ->get(['a.uuid', 'u.email as actor_email', 'a.action', 'a.target_type', 'a.target_id', 'a.reason', 'a.before_state', 'a.after_state', 'a.ip_address', 'a.created_at'])
            ->map(static fn (object $row): array => [
                'uuid' => (string) $row->uuid,
                'actor_email' => $row->actor_email,
                'action' => (string) $row->action,
                'target_type' => (string) $row->target_type,
                'target_id' => $row->target_id,
                'reason' => $row->reason,
                'before_state' => $row->before_state !== null ? json_decode((string) $row->before_state, true) : null,
                'after_state' => $row->after_state !== null ? json_decode((string) $row->after_state, true) : null,
                'ip_address' => $row->ip_address,
                'created_at' => (string) $row->created_at,
            ])->all();

        return Api::success($logs);
    }

    public function settings(): JsonResponse
    {
        $settings = DB::table('system_settings')->orderBy('key')->get(['key', 'value', 'value_type', 'is_public', 'updated_at'])->all();

        return Api::success($settings);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var array{settings: array<string, string>} $data */
        $data = $request->validate([
            'settings' => ['required', 'array', 'min:1'],
            'settings.*' => ['required', 'string', 'max:1000'],
        ]);

        $before = DB::table('system_settings')->whereIn('key', array_keys($data['settings']))->pluck('value', 'key')->all();

        foreach ($data['settings'] as $key => $value) {
            DB::table('system_settings')->updateOrInsert(
                ['key' => (string) $key],
                [
                    'value' => (string) $value,
                    'updated_by' => $actor->id,
                    'updated_at' => now()->utc(),
                    'created_at' => now()->utc(),
                ],
            );
        }

        $auditUuid = $this->audit->log(
            actor: $actor,
            action: 'admin.settings.updated',
            targetType: 'system_settings',
            targetId: implode(',', array_keys($data['settings'])),
            reason: 'Mise à jour des paramètres globaux',
            before: $before,
            after: $data['settings'],
        );

        return Api::success(['updated_keys' => array_keys($data['settings']), 'audit_uuid' => $auditUuid]);
    }
}
