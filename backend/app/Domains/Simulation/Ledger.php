<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

use App\Shared\Support\DecimalMath as D;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class Ledger
{
    public function post(int $portfolioId, string $type, string $amount, ?int $ticketId = null, ?string $transactionUuid = null): void
    {
        if (DB::transactionLevel() < 1) {
            throw new \LogicException('Transaction required');
        }
        $portfolio = DB::table('portfolios')->where('id', $portfolioId);
        $current = $portfolio->lockForUpdate()->firstOrFail();
        $balance = D::add((string) $current->available_balance, $amount);
        abort_if(D::comp($balance, '0') < 0, 422, 'Solde virtuel insuffisant');
        DB::table('portfolio_transactions')->insert(['uuid' => $transactionUuid ?? Str::uuid(), 'portfolio_id' => $portfolioId, 'type' => $type, 'ticket_id' => $ticketId, 'amount' => $amount, 'balance_after' => $balance, 'created_at' => now()]);
        $portfolio->update(['available_balance' => $balance]);
    }
}
