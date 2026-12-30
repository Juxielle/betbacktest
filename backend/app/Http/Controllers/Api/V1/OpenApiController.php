<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

final class OpenApiController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $brand = (string) config('betlab.app_name', 'BETLAB');

        return response()->json([
            'openapi' => '3.1.0',
            'info' => [
                'title' => $brand.' REST API',
                'version' => '1.0.0',
                'description' => 'International Sports Betting Backtesting & Virtual Simulation SaaS API. Strictly virtual capital with zero real-money betting, deposits, withdrawals, or payouts.',
            ],
            'servers' => [
                ['url' => '/api/v1', 'description' => 'Primary API v1'],
            ],
            'components' => [
                'securitySchemes' => [
                    'sanctumBearer' => [
                        'type' => 'http',
                        'scheme' => 'bearer',
                        'description' => 'Laravel Sanctum Personal Access Token (Mobile/API) or SPA Cookie',
                    ],
                ],
            ],
            'paths' => [
                '/health' => ['get' => ['tags' => ['System'], 'summary' => 'Healthcheck MySQL & Redis']],
                '/plans' => ['get' => ['tags' => ['Subscriptions'], 'summary' => 'List configurable SaaS subscription plans']],
                '/auth/register' => ['post' => ['tags' => ['Identity'], 'summary' => 'Register user with virtual-only terms acceptance']],
                '/auth/login' => ['post' => ['tags' => ['Identity'], 'summary' => 'Authenticate and issue device-bound Sanctum token']],
                '/auth/me' => ['get' => ['tags' => ['Identity'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Current user profile, roles & permissions']],
                '/matches' => ['get' => ['tags' => ['Sports & Odds'], 'summary' => 'Upcoming matches and odds snapshots']],
                '/portfolios' => ['get' => ['tags' => ['Bankroll'], 'security' => [['sanctumBearer' => []]], 'summary' => 'List virtual portfolios'], 'post' => ['tags' => ['Bankroll'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Create virtual portfolio']],
                '/staking/preview' => ['post' => ['tags' => ['Bankroll'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Preview stake calculation across 6 staking methods']],
                '/tickets' => ['get' => ['tags' => ['Simulation'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Ticket history'], 'post' => ['tags' => ['Simulation'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Draft virtual ticket']],
                '/tickets/{uuid}/validate' => ['post' => ['tags' => ['Simulation'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Validate virtual ticket idempotently under row lock']],
                '/strategies' => ['get' => ['tags' => ['Strategies'], 'security' => [['sanctumBearer' => []]], 'summary' => 'List user strategies'], 'post' => ['tags' => ['Strategies'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Create structured strategy']],
                '/backtests' => ['get' => ['tags' => ['Backtesting'], 'security' => [['sanctumBearer' => []]], 'summary' => 'List backtest runs'], 'post' => ['tags' => ['Backtesting'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Queue anti-bias historical backtest']],
                '/backtests/{uuid}/export' => ['get' => ['tags' => ['Backtesting'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Export backtest report (CSV/JSON)']],
                '/strategy-comparisons' => ['get' => ['tags' => ['Backtesting'], 'security' => [['sanctumBearer' => []]], 'summary' => 'List saved comparisons'], 'post' => ['tags' => ['Backtesting'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Compare 2–5 strategies on identical period and capital']],
                '/analytics/overview' => ['get' => ['tags' => ['Analytics'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Consolidated dashboard KPIs, equity curve, and breakdowns']],
                '/challenges' => ['get' => ['tags' => ['Gamification'], 'security' => [['sanctumBearer' => []]], 'summary' => 'List weekly/monthly virtual challenges']],
                '/challenges/{uuid}/join' => ['post' => ['tags' => ['Gamification'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Join challenge with standardized virtual portfolio']],
                '/challenges/{uuid}/leaderboard' => ['get' => ['tags' => ['Gamification'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Equitable challenge leaderboard']],
                '/gamification/profile' => ['get' => ['tags' => ['Gamification'], 'security' => [['sanctumBearer' => []]], 'summary' => 'XP, level, badges, and learning objectives']],
                '/notifications' => ['get' => ['tags' => ['Notifications'], 'security' => [['sanctumBearer' => []]], 'summary' => 'List in-app notifications']],
                '/sync' => ['post' => ['tags' => ['Mobile Sync'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Idempotent offline batch push']],
                '/sync/pull' => ['get' => ['tags' => ['Mobile Sync'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Delta pull for offline SQLite mirror']],
                '/admin/dashboard' => ['get' => ['tags' => ['Administration'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Platform commercial & usage KPIs (MRR, ARR, churn, backtests)']],
                '/admin/users' => ['get' => ['tags' => ['Administration'], 'security' => [['sanctumBearer' => []]], 'summary' => 'List & search platform users']],
                '/admin/plans' => ['get' => ['tags' => ['Administration'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Manage configurable plans and quotas']],
                '/admin/tickets/{uuid}/resettle' => ['post' => ['tags' => ['Administration'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Audited administrative ticket resettlement']],
                '/admin/audit-logs' => ['get' => ['tags' => ['Administration'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Read administrative audit logs']],
                '/admin/settings' => ['get' => ['tags' => ['Administration'], 'security' => [['sanctumBearer' => []]], 'summary' => 'Read/update global system settings']],
            ],
        ]);
    }
}
