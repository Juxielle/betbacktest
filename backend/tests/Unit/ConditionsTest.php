<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Domains\Backtesting\Conditions;
use Tests\TestCase;

final class ConditionsTest extends TestCase
{
    public function test_combines_only_pre_match_conditions(): void
    {
        $rules = ['logic' => 'OR', 'groups' => [
            ['logic' => 'AND', 'conditions' => [['field' => 'home', 'operator' => 'contains', 'value' => 'ville'], ['field' => 'odds', 'operator' => 'between', 'value' => '1.5', 'upper' => '2']]],
            ['logic' => 'OR', 'conditions' => [['field' => 'weekday', 'operator' => 'eq', 'value' => '7']]],
        ]];
        Conditions::validate($rules);
        $this->assertTrue(Conditions::accepts($rules, '2', 'Libreville', 'Oyem', '2026-01-05 13:00:00'));
        $this->assertFalse(Conditions::accepts($rules, '2.01', 'Libreville', 'Oyem', '2026-01-05 13:00:00'));
        $rules['groups'][0]['conditions'][0]['field'] = 'home_score';
        $this->assertTrue(validator($rules, Conditions::rules())->fails());
    }
}
