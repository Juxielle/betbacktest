<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Http\Requests;

use App\Domains\Subscription\Enums\BillingCycle;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class SubscribeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'plan_slug' => ['required', 'string', 'exists:plans,slug'],
            'billing_cycle' => ['required', 'string', Rule::enum(BillingCycle::class)],
            'payment_provider' => ['sometimes', 'string', 'max:32'],
            'coupon_code' => ['nullable', 'string', 'max:64'],
        ];
    }
}
