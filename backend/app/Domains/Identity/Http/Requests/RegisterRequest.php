<?php

declare(strict_types=1);

namespace App\Domains\Identity\Http\Requests;

use App\Domains\Identity\Enums\DevicePlatform;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

final class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'email' => ['required', 'string', 'email:rfc', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()],
            'accept_virtual_terms' => ['required', 'accepted'],
            'locale' => ['sometimes', 'string', Rule::in((array) config('betlab.supported_locales', ['fr', 'en']))],
            'timezone' => ['sometimes', 'string', 'timezone:all'],
            'display_currency' => ['sometimes', 'string', Rule::in((array) config('betlab.supported_currencies', ['EUR', 'XAF', 'USD']))],
            'device_uuid' => ['sometimes', 'string', 'max:100'],
            'device_name' => ['sometimes', 'string', 'max:120'],
            'platform' => ['sometimes', 'string', Rule::enum(DevicePlatform::class)],
            'app_version' => ['sometimes', 'string', 'max:32'],
        ];
    }
}
