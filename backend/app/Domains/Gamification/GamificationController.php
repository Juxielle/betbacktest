<?php

declare(strict_types=1);

namespace App\Domains\Gamification;

use App\Domains\Backtesting\Metrics;
use App\Domains\Simulation\Ledger;
use App\Models\User;
use App\Shared\Http\ApiResponse as Api;
use App\Shared\Support\DecimalMath as D;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class GamificationController
{
    public function __construct(private readonly Ledger $ledger) {}

    public function challenges(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $challenges = DB::table('challenges')->orderByDesc('starts_at')->get();
        $joinedIds = DB::table('challenge_entries')
            ->where('user_id', $user->id)
            ->pluck('portfolio_id', 'challenge_id')
            ->all();

        $counts = DB::table('challenge_entries')
            ->selectRaw('challenge_id, COUNT(*) as total')
            ->groupBy('challenge_id')
            ->pluck('total', 'challenge_id')
            ->all();

        $items = $challenges->map(static function (object $c) use ($joinedIds, $counts): array {
            $id = (int) $c->id;

            return [
                'uuid' => (string) $c->uuid,
                'slug' => (string) $c->slug,
                'title' => (string) $c->title,
                'description' => (string) $c->description,
                'period_type' => (string) $c->period_type,
                'initial_capital' => (string) $c->initial_capital,
                'currency' => (string) $c->currency,
                'min_decided_bets' => (int) $c->min_decided_bets,
                'starts_at' => (string) $c->starts_at,
                'ends_at' => (string) $c->ends_at,
                'status' => (string) $c->status,
                'participants_count' => (int) ($counts[$id] ?? 0),
                'joined' => array_key_exists($id, $joinedIds),
                'non_monetary_notice' => 'Challenge 100 % virtuel — aucune récompense monétaire.',
            ];
        })->all();

        return Api::success($items);
    }

    public function join(Request $request, string $uuid): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $challenge = DB::table('challenges')->where('uuid', $uuid)->first();
        if ($challenge === null) {
            return Api::error('CHALLENGE_NOT_FOUND', 'Challenge not found.', 404);
        }

        if ($challenge->status !== 'active') {
            return Api::error('CHALLENGE_NOT_ACTIVE', 'This challenge is not open for registration.', 422);
        }

        $result = DB::transaction(function () use ($user, $challenge): array {
            $existing = DB::table('challenge_entries')
                ->where('challenge_id', $challenge->id)
                ->where('user_id', $user->id)
                ->first();

            if ($existing !== null) {
                $portfolioUuid = DB::table('portfolios')->where('id', $existing->portfolio_id)->value('uuid');

                return ['entry_uuid' => (string) $existing->uuid, 'portfolio_uuid' => (string) $portfolioUuid, 'already_joined' => true];
            }

            // Provision a dedicated standardized virtual challenge portfolio for 100% fair leaderboards
            $portfolioUuid = (string) Str::uuid();
            $portfolioId = DB::table('portfolios')->insertGetId([
                'uuid' => $portfolioUuid,
                'user_id' => $user->id,
                'name' => 'Challenge: '.substr((string) $challenge->title, 0, 60),
                'currency' => (string) $challenge->currency,
                'initial_capital' => (string) $challenge->initial_capital,
                'available_balance' => '0.00',
            ]);

            $this->ledger->post($portfolioId, 'initial_capital', (string) $challenge->initial_capital);

            $entryUuid = (string) Str::uuid();
            DB::table('challenge_entries')->insert([
                'uuid' => $entryUuid,
                'challenge_id' => $challenge->id,
                'user_id' => $user->id,
                'portfolio_id' => $portfolioId,
                'joined_at' => now()->utc(),
                'created_at' => now()->utc(),
                'updated_at' => now()->utc(),
            ]);

            $this->awardBadge($user, 'challenge_competitor');

            $user->notify(new PlatformNotification(
                category: 'challenge',
                title: 'Inscription au challenge confirmée',
                body: 'Vous avez rejoint "'.$challenge->title.'" avec un capital virtuel standardisé de '.$challenge->initial_capital.' '.$challenge->currency.'.',
                meta: ['challenge_uuid' => (string) $challenge->uuid, 'portfolio_uuid' => $portfolioUuid],
            ));

            return ['entry_uuid' => $entryUuid, 'portfolio_uuid' => $portfolioUuid, 'already_joined' => false];
        });

        return Api::success($result, $result['already_joined'] ? 200 : 201);
    }

    public function leaderboard(string $uuid): JsonResponse
    {
        $challenge = DB::table('challenges')->where('uuid', $uuid)->first();
        if ($challenge === null) {
            return Api::error('CHALLENGE_NOT_FOUND', 'Challenge not found.', 404);
        }

        $entries = DB::table('challenge_entries as ce')
            ->join('users as u', 'u.id', '=', 'ce.user_id')
            ->leftJoin('user_profiles as up', 'up.user_id', '=', 'u.id')
            ->where('ce.challenge_id', $challenge->id)
            ->get(['ce.portfolio_id', 'u.uuid as user_uuid', 'u.name', 'up.display_name']);

        $minBets = (int) $challenge->min_decided_bets;
        $initialCapital = (string) $challenge->initial_capital;
        $board = [];

        foreach ($entries as $entry) {
            $bets = [];
            if ($entry->portfolio_id !== null) {
                $bets = DB::table('tickets as t')
                    ->join('ticket_settlements as s', function ($join): void {
                        $join->on('s.ticket_id', '=', 't.id')
                            ->whereRaw('s.version = (SELECT MAX(s2.version) FROM ticket_settlements s2 WHERE s2.ticket_id = t.id)');
                    })
                    ->where('t.portfolio_id', $entry->portfolio_id)
                    ->whereBetween('t.created_at', [$challenge->starts_at, $challenge->ends_at])
                    ->orderBy('s.id')
                    ->get(['s.status', 's.payout', 't.stake'])
                    ->map(static fn (object $b): array => [
                        'status' => (string) $b->status,
                        'stake' => (string) $b->stake,
                        'payout' => (string) $b->payout,
                    ])
                    ->all();
            }

            $metrics = Metrics::summarize($bets, $initialCapital);
            $decided = (int) $metrics['decided_bets'];

            $board[] = [
                'user_uuid' => (string) $entry->user_uuid,
                'display_name' => (string) ($entry->display_name ?? $entry->name),
                'decided_bets' => $decided,
                'qualified' => $decided >= $minBets,
                'roi_pct' => $metrics['roi_pct'] ?? '0.0000',
                'yield_pct' => $metrics['yield_pct'] ?? '0.0000',
                'win_rate_pct' => $metrics['win_rate_pct'] ?? '0.0000',
                'net_profit' => (string) $metrics['net_profit'],
                'max_drawdown_pct' => (string) $metrics['max_drawdown_pct'],
            ];
        }

        usort($board, static function (array $a, array $b): int {
            if ($a['qualified'] !== $b['qualified']) {
                return $a['qualified'] ? -1 : 1;
            }
            $yieldCmp = D::comp((string) $b['yield_pct'], (string) $a['yield_pct']);
            if ($yieldCmp !== 0) {
                return $yieldCmp;
            }

            return D::comp((string) $a['max_drawdown_pct'], (string) $b['max_drawdown_pct']);
        });

        foreach ($board as $idx => &$row) {
            $row['rank'] = $idx + 1;
        }
        unset($row);

        return Api::success([
            'challenge' => [
                'uuid' => (string) $challenge->uuid,
                'title' => (string) $challenge->title,
                'period_type' => (string) $challenge->period_type,
                'initial_capital' => $initialCapital,
                'currency' => (string) $challenge->currency,
                'min_decided_bets' => $minBets,
            ],
            'entries' => $board,
        ]);
    }

    public function profile(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $allBadges = DB::table('badges')->orderBy('id')->get();
        $unlockedBadgeIds = DB::table('user_badges')
            ->where('user_id', $user->id)
            ->pluck('awarded_at', 'badge_id')
            ->all();

        $allObjectives = DB::table('learning_objectives')->orderBy('sort_order')->get();
        $completedObjectiveIds = DB::table('user_learning_progress')
            ->where('user_id', $user->id)
            ->pluck('completed_at', 'learning_objective_id')
            ->all();

        $xp = 0;
        $badges = [];
        foreach ($allBadges as $b) {
            $unlocked = array_key_exists((int) $b->id, $unlockedBadgeIds);
            if ($unlocked) {
                $xp += (int) $b->xp_reward;
            }
            $badges[] = [
                'slug' => (string) $b->slug,
                'name' => (string) $b->name,
                'description' => (string) $b->description,
                'icon' => (string) $b->icon,
                'xp_reward' => (int) $b->xp_reward,
                'unlocked' => $unlocked,
                'awarded_at' => $unlocked ? (string) $unlockedBadgeIds[(int) $b->id] : null,
            ];
        }

        $objectives = [];
        foreach ($allObjectives as $o) {
            $completed = array_key_exists((int) $o->id, $completedObjectiveIds);
            if ($completed) {
                $xp += (int) $o->xp_reward;
            }
            $objectives[] = [
                'slug' => (string) $o->slug,
                'title' => (string) $o->title,
                'description' => (string) $o->description,
                'xp_reward' => (int) $o->xp_reward,
                'completed' => $completed,
                'completed_at' => $completed ? (string) $completedObjectiveIds[(int) $o->id] : null,
            ];
        }

        $level = (int) floor($xp / 100) + 1;

        return Api::success([
            'xp' => $xp,
            'level' => $level,
            'next_level_xp' => $level * 100,
            'badges' => $badges,
            'learning_objectives' => $objectives,
        ]);
    }

    public function completeObjective(Request $request, string $slug): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $objective = DB::table('learning_objectives')->where('slug', $slug)->first();
        if ($objective === null) {
            return Api::error('OBJECTIVE_NOT_FOUND', 'Learning objective not found.', 404);
        }

        $already = DB::table('user_learning_progress')
            ->where('user_id', $user->id)
            ->where('learning_objective_id', $objective->id)
            ->exists();

        if (! $already) {
            DB::table('user_learning_progress')->insert([
                'user_id' => $user->id,
                'learning_objective_id' => $objective->id,
                'completed_at' => now()->utc(),
            ]);

            if ($slug === 'manage_drawdown') {
                $this->awardBadge($user, 'bankroll_discipline');
            }
        }

        return Api::success([
            'slug' => $slug,
            'completed' => true,
            'xp_reward' => (int) $objective->xp_reward,
        ]);
    }

    private function awardBadge(User $user, string $badgeSlug): void
    {
        $badge = DB::table('badges')->where('slug', $badgeSlug)->first();
        if ($badge === null) {
            return;
        }

        DB::table('user_badges')->insertOrIgnore([
            'user_id' => $user->id,
            'badge_id' => $badge->id,
            'awarded_at' => now()->utc(),
        ]);
    }
}
