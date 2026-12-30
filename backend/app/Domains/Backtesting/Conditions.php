<?php

declare(strict_types=1);

namespace App\Domains\Backtesting;

use App\Shared\Support\DecimalMath as D;
use Illuminate\Validation\ValidationException;

final class Conditions
{
    public const FIELDS = ['odds', 'implied_probability', 'weekday', 'home', 'away'];

    public const OPERATORS = ['eq', 'neq', 'lt', 'lte', 'gt', 'gte', 'between', 'contains'];

    /** @return array<string,mixed> */
    public static function rules(): array
    {
        $key = 'groups.*.conditions.*.';

        return [
            'logic' => 'sometimes|in:AND,OR', 'groups' => 'sometimes|array|list|min:1|max:8',
            'groups.*' => 'array:logic,conditions', 'groups.*.logic' => 'required|in:AND,OR',
            'groups.*.conditions' => 'required|array|list|min:1|max:12',
            'groups.*.conditions.*' => 'array:field,operator,value,upper',
            $key.'field' => 'required|in:'.implode(',', self::FIELDS),
            $key.'operator' => 'required|in:'.implode(',', self::OPERATORS),
            $key.'value' => 'required|string|max:100',
            $key.'upper' => ['sometimes', 'string', 'regex:/^\d{1,8}(\.\d{1,6})?$/'],
        ];
    }

    /** @param array<string,mixed> $rules */
    public static function validate(array $rules): void
    {
        foreach ($rules['groups'] ?? [] as $group) {
            foreach ($group['conditions'] as $c) {
                $text = in_array($c['field'], ['home', 'away'], true);
                $op = $c['operator'];
                $valid = $text ? in_array($op, ['eq', 'neq', 'contains'], true) : ($op !== 'contains' && preg_match('/^\d{1,8}(\.\d{1,6})?$/D', $c['value']) && ($op !== 'between' || (isset($c['upper']) && D::comp($c['value'], $c['upper']) <= 0)));
                if (! $valid) {
                    throw ValidationException::withMessages(['groups' => 'Condition incompatible avec la métrique']);
                }
            }
        }
    }

    /** @param array<string,mixed> $rules */
    public static function accepts(array $rules, string $odds, string $home, string $away, string $kickoff): bool
    {
        if (empty($rules['groups'])) {
            return true;
        }
        $features = ['odds' => $odds, 'implied_probability' => bcdiv('1', $odds, 8), 'weekday' => gmdate('N', strtotime($kickoff.' UTC')), 'home' => $home, 'away' => $away];
        $groups = [];
        foreach ($rules['groups'] as $group) {
            $matches = [];
            foreach ($group['conditions'] as $c) {
                $v = $features[$c['field']];
                $target = $c['value'];
                $cmp = in_array($c['field'], ['home', 'away'], true) ? strcmp($v, $target) : D::comp($v, $target);
                $matches[] = match ($c['operator']) {
                    'eq' => $cmp === 0,'neq' => $cmp !== 0,'lt' => $cmp < 0,'lte' => $cmp <= 0,'gt' => $cmp > 0,'gte' => $cmp >= 0,
                    'between' => $cmp >= 0 && D::comp($v, $c['upper']) <= 0,'contains' => str_contains($v, $target),
                    default => throw new \DomainException('Opérateur inconnu')
                };
            }
            $groups[] = $group['logic'] === 'AND' ? ! in_array(false, $matches, true) : in_array(true, $matches, true);
        }

        return ($rules['logic'] ?? 'AND') === 'AND' ? ! in_array(false, $groups, true) : in_array(true, $groups, true);
    }
}
