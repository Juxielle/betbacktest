<?php

declare(strict_types=1);

namespace App\Models;

use App\Domains\Identity\Enums\RoleSlug;
use App\Domains\Identity\Enums\UserStatus;
use App\Domains\Identity\Models\Role;
use App\Domains\Identity\Models\UserDevice;
use App\Domains\Identity\Models\UserPreference;
use App\Domains\Identity\Models\UserProfile;
use App\Domains\Subscription\Enums\SubscriptionStatus;
use App\Domains\Subscription\Models\Plan;
use App\Domains\Subscription\Models\Subscription;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;

/**
 * @property UserStatus $status
 * @property Carbon|null $last_login_at
 * @property Carbon|null $email_verified_at
 */
#[Fillable(['uuid', 'name', 'email', 'password', 'status', 'locale', 'timezone', 'last_login_at'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    protected static function booted(): void
    {
        static::creating(function (self $user): void {
            if (empty($user->uuid)) {
                $user->uuid = (string) Str::uuid();
            }
            if (empty($user->status)) {
                $user->status = UserStatus::ACTIVE;
            }
            if (empty($user->locale)) {
                $user->locale = (string) config('betlab.default_locale', 'fr');
            }
            if (empty($user->timezone)) {
                $user->timezone = 'UTC';
            }
        });
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'status' => UserStatus::class,
        ];
    }

    /** @return HasOne<UserProfile, $this> */
    public function profile(): HasOne
    {
        return $this->hasOne(UserProfile::class);
    }

    /** @return HasOne<UserPreference, $this> */
    public function preferences(): HasOne
    {
        return $this->hasOne(UserPreference::class);
    }

    /** @return HasMany<UserDevice, $this> */
    public function devices(): HasMany
    {
        return $this->hasMany(UserDevice::class);
    }

    /** @return BelongsToMany<Role, $this> */
    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_roles')
            ->withPivot(['assigned_by', 'assigned_at']);
    }

    /** @return HasMany<Subscription, $this> */
    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function activeSubscription(): ?Subscription
    {
        return $this->subscriptions()
            ->with('plan.features')
            ->whereIn('status', [
                SubscriptionStatus::ACTIVE->value,
                SubscriptionStatus::TRIALING->value,
                SubscriptionStatus::PAST_DUE->value,
            ])
            ->latest('id')
            ->first();
    }

    public function effectivePlan(): ?Plan
    {
        $sub = $this->activeSubscription();
        if ($sub !== null && $sub->plan !== null) {
            return $sub->plan;
        }

        return Plan::query()->with('features')->where('is_default', true)->first();
    }

    public function hasRole(RoleSlug|string $slug): bool
    {
        $value = $slug instanceof RoleSlug ? $slug->value : $slug;

        return $this->roles()->where('slug', $value)->exists();
    }

    /** @param list<RoleSlug|string> $slugs */
    public function hasAnyRole(array $slugs): bool
    {
        $values = array_map(
            fn (RoleSlug|string $slug): string => $slug instanceof RoleSlug ? $slug->value : $slug,
            $slugs,
        );

        return $this->roles()->whereIn('slug', $values)->exists();
    }

    public function isSuperAdmin(): bool
    {
        return $this->hasRole(RoleSlug::SUPER_ADMIN);
    }

    public function isAdmin(): bool
    {
        return $this->hasAnyRole([RoleSlug::ADMIN, RoleSlug::SUPER_ADMIN]);
    }

    public function hasPermission(string $permissionSlug): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        return $this->roles()
            ->whereHas('permissions', fn ($q) => $q->where('slug', $permissionSlug))
            ->exists();
    }

    /** @return list<string> */
    public function permissionSlugs(): array
    {
        if ($this->isSuperAdmin()) {
            return ['*'];
        }

        /** @var list<string> */
        return $this->roles()
            ->with('permissions:id,slug')
            ->get()
            ->flatMap(fn (Role $role) => $role->permissions->pluck('slug'))
            ->unique()
            ->values()
            ->all();
    }
}
