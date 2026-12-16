<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DevTestAccountsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

final class DevTestAccountsSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_default_seeding_creates_both_accounts_without_overwriting_them(): void
    {
        $this->seed();
        foreach (['admin' => 'admin', 'client' => 'user'] as $login => $role) {
            $user = User::where('email', $login.'@gmail.com')->sole();
            $this->assertTrue(Hash::check($login, $user->password));
            $this->assertTrue($user->hasVerifiedEmail());
            $this->assertSame([$role], $user->roles()->pluck('slug')->all());
            $this->assertSame('free', $user->activeSubscription()?->plan?->slug);
            $this->assertNotNull($user->profile);
            $this->assertNotNull($user->preferences);
            $this->assertSame(0, $user->tokens()->count());
        }

        $user->update(['password' => 'ChangedTest123']);
        $this->seed(DevTestAccountsSeeder::class);
        $this->assertTrue(Hash::check('ChangedTest123', $user->refresh()->password));
        $this->assertSame(1, $user->subscriptions()->count());
        $this->assertSame(2, User::whereIn('email', ['admin@gmail.com', 'client@gmail.com'])->count());
    }

    public function test_direct_execution_is_blocked_in_production(): void
    {
        $this->app->detectEnvironment(fn () => 'production');
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('DevTestAccountsSeeder requires');
        $this->app->call([new DevTestAccountsSeeder, 'run']);
    }
}
