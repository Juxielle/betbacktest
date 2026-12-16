<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Requests;

use App\Domains\Identity\Enums\OddsFormat;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdatePreferencesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'locale' => ['sometimes', 'string', Rule::in((array) config('betlab.supported_locales', ['fr', 'en']))],
            'timezone' => ['sometimes', 'string', 'timezone:all'],
            'display_currency' => ['sometimes', 'string', Rule::in((array) config('betlab.supported_currencies', ['EUR', 'XAF', 'USD']))],
            'odds_format' => ['sometimes', 'string', Rule::enum(OddsFormat::class)],
            'default_staking_method' => ['sometimes', 'string', Rule::in(['fixed', 'percentage', 'proportional', 'flat', 'fractional_kelly', 'custom'])],
            'notification_channels' => ['sometimes', 'array'],
            'notifications_email' => ['sometimes', 'boolean'],
            'notifications_push' => ['sometimes', 'boolean'],
            'notifications_in_app' => ['sometimes', 'boolean'],
            'quiet_hours_start' => ['nullable', 'string', 'regex:/^\d{2}:\d{2}$/'],
            'quiet_hours_end' => ['nullable', 'string', 'regex:/^\d{2}:\d{2}$/'],
        ];
    }
}
