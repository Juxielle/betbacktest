<?php

declare(strict_types=1);

namespace App\Domains\Identity\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserProfile extends Model
{
    protected $fillable = [
        'user_id',
        'first_name',
        'last_name',
        'display_name',
        'country_code',
        'bio',
        'avatar_url',
        'experience_level',
        'accepted_terms_at',
        'accepted_virtual_disclaimer_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'accepted_terms_at' => 'datetime',
            'accepted_virtual_disclaimer_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
