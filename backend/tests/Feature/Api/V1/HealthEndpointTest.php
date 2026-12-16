<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1;

use Tests\TestCase;

final class HealthEndpointTest extends TestCase
{
    public function test_api_v1_health_endpoint_returns_healthy_with_mysql_and_redis(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertOk()
            ->assertJsonPath('data.status', 'healthy')
            ->assertJsonPath('data.app_name', 'BETLAB')
            ->assertJsonPath('data.virtual_only', true)
            ->assertJsonPath('data.services.mysql', 'ok')
            ->assertJsonPath('data.services.redis', 'ok')
            ->assertJsonPath('meta.api_version', 'v1');
    }
}
