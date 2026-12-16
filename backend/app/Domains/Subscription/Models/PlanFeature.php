<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlanFeature extends Model
{
    protected $fillable = [
        'plan_id',
        'feature_key',
        'feature_type',
        'value',
        'description',
    ];

    /** @return BelongsTo<Plan, $this> */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function typedValue(): bool|int|string
    {
        return match ($this->feature_type) {
            'boolean' => in_array(strtolower($this->value), ['1', 'true', 'yes'], true),
            'integer' => (int) $this->value,
            default => $this->value,
        };
    }
}
