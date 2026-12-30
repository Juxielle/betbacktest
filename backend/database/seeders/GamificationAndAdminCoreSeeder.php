<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GamificationAndAdminCoreSeeder extends Seeder
{
    public function run(): void
    {
        $now = now()->utc();

        $badges = [
            [
                'slug' => 'first_simulation',
                'name' => 'Premier Ticket Virtuel',
                'description' => 'Valider votre première simulation avec capital fictif.',
                'icon' => 'ticket',
                'xp_reward' => 50,
            ],
            [
                'slug' => 'bankroll_discipline',
                'name' => 'Discipline Bankroll',
                'description' => 'Terminer l\'objectif d\'apprentissage sur la gestion de mise.',
                'icon' => 'shield',
                'xp_reward' => 100,
            ],
            [
                'slug' => 'quant_explorer',
                'name' => 'Explorateur Quantitatif',
                'description' => 'Exécuter un premier backtest historique anti-biais.',
                'icon' => 'trending-up',
                'xp_reward' => 150,
            ],
            [
                'slug' => 'challenge_competitor',
                'name' => 'Compétiteur BETLAB',
                'description' => 'Rejoindre un challenge communautaire virtuel.',
                'icon' => 'trophy',
                'xp_reward' => 75,
            ],
        ];

        foreach ($badges as $badge) {
            DB::table('badges')->updateOrInsert(
                ['slug' => $badge['slug']],
                array_merge($badge, ['updated_at' => $now, 'created_at' => $now]),
            );
        }

        $objectives = [
            [
                'slug' => 'understand_virtual_capital',
                'title' => 'Comprendre le capital fictif et le ledger immuable',
                'description' => 'Découvrir pourquoi chaque simulation virtuelle est tracée dans un registre comptable immuable sans aucune valeur monétaire.',
                'xp_reward' => 40,
                'sort_order' => 1,
            ],
            [
                'slug' => 'master_yield_vs_roi',
                'title' => 'Distinguer Taux de réussite, Yield et ROI',
                'description' => 'Savoir pourquoi un taux de réussite élevé seul ne garantit pas un Yield positif, et comment les paris remboursés sont exclus du dénominateur.',
                'xp_reward' => 60,
                'sort_order' => 2,
            ],
            [
                'slug' => 'avoid_lookahead_bias',
                'title' => 'Prévenir le look-ahead bias et le sur-apprentissage',
                'description' => 'Utiliser la séparation chronologique Train/Validation et le Walk-Forward pour évaluer une stratégie sans fuite de données futures.',
                'xp_reward' => 80,
                'sort_order' => 3,
            ],
            [
                'slug' => 'manage_drawdown',
                'title' => 'Piloter le drawdown maximal avec la gestion des mises',
                'description' => 'Comparer mise fixe, pourcentage du capital et Kelly fractionné afin de limiter les séries perdantes.',
                'xp_reward' => 70,
                'sort_order' => 4,
            ],
        ];

        foreach ($objectives as $obj) {
            DB::table('learning_objectives')->updateOrInsert(
                ['slug' => $obj['slug']],
                array_merge($obj, ['updated_at' => $now, 'created_at' => $now]),
            );
        }

        $challenges = [
            [
                'slug' => 'weekly-discipline-cup',
                'title' => 'Challenge Hebdomadaire — Discipline & Yield',
                'description' => 'Portefeuille virtuel standardisé de 1 000,00 EUR. Classement équitable basé sur le Yield et le ROI (minimum 5 paris décidés). Zéro dotation monétaire.',
                'period_type' => 'weekly',
                'initial_capital' => '1000.00',
                'currency' => 'EUR',
                'min_decided_bets' => 5,
                'starts_at' => $now->copy()->startOfWeek(),
                'ends_at' => $now->copy()->endOfWeek(),
                'status' => 'active',
                'rules_json' => json_encode([
                    'no_real_money' => true,
                    'ranking_metric' => 'yield_pct',
                    'tie_breaker' => 'max_drawdown_pct_asc',
                ], JSON_THROW_ON_ERROR),
            ],
            [
                'slug' => 'monthly-quant-league',
                'title' => 'Ligue Mensuelle — Régularité Quantitative',
                'description' => 'Challenge mensuel sur capital fictif identique de 2 500,00 EUR. Évalue la constance sur un échantillon plus large (minimum 10 paris décidés).',
                'period_type' => 'monthly',
                'initial_capital' => '2500.00',
                'currency' => 'EUR',
                'min_decided_bets' => 10,
                'starts_at' => $now->copy()->startOfMonth(),
                'ends_at' => $now->copy()->endOfMonth(),
                'status' => 'active',
                'rules_json' => json_encode([
                    'no_real_money' => true,
                    'ranking_metric' => 'roi_pct',
                    'tie_breaker' => 'yield_pct_desc',
                ], JSON_THROW_ON_ERROR),
            ],
        ];

        foreach ($challenges as $challenge) {
            $existing = DB::table('challenges')->where('slug', $challenge['slug'])->first();
            if ($existing === null) {
                DB::table('challenges')->insert(array_merge($challenge, [
                    'uuid' => (string) Str::uuid(),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]));
            } else {
                DB::table('challenges')->where('id', $existing->id)->update(array_merge($challenge, [
                    'updated_at' => $now,
                ]));
            }
        }

        $settings = [
            ['key' => 'app.brand_name', 'value' => (string) config('betlab.app_name', 'BETLAB'), 'value_type' => 'string', 'is_public' => true],
            ['key' => 'app.virtual_only_disclaimer', 'value' => 'Capital 100 % fictif sans valeur monétaire. Les performances passées de backtesting ne garantissent pas les résultats futurs.', 'value_type' => 'string', 'is_public' => true],
            ['key' => 'backtesting.min_sample_warning', 'value' => '30', 'value_type' => 'integer', 'is_public' => true],
            ['key' => 'providers.estimated_monthly_cost_eur', 'value' => '49.00', 'value_type' => 'decimal', 'is_public' => false],
        ];

        foreach ($settings as $setting) {
            DB::table('system_settings')->updateOrInsert(
                ['key' => $setting['key']],
                array_merge($setting, ['updated_at' => $now, 'created_at' => $now]),
            );
        }
    }
}
