<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Resources;

use App\Domains\Subscription\Models\Invoice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Invoice
 */
final class InvoiceResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'uuid' => $this->uuid,
            'invoice_number' => $this->invoice_number,
            'subtotal' => (string) $this->subtotal,
            'discount_amount' => (string) $this->discount_amount,
            'tax_amount' => (string) $this->tax_amount,
            'total' => (string) $this->total,
            'currency' => $this->currency,
            'status' => $this->status,
            'issued_at' => $this->issued_at?->utc()->toIso8601String(),
            'paid_at' => $this->paid_at?->utc()->toIso8601String(),
        ];
    }
}
