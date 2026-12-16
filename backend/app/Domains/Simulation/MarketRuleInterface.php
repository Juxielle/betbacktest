<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

interface MarketRuleInterface
{
    public function evaluate(object $match, string $selection): string;
}
