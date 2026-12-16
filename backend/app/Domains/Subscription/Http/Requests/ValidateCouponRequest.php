<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Requests;

use App\Domains\Subscription\Enums\BillingCycle;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ValidateCouponRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:64'],
            'plan_slug' => ['required', 'string', 'exists:plans,slug'],
            'billing_cycle' => ['required', 'string', Rule::enum(BillingCycle::class)],
        ];
    }
}
