<?php

declare(strict_types=1);

namespace App\Domains\Simulation;

final class Football implements MarketRuleInterface
{
    public const PRICES = ['1' => '1.8500', 'X' => '3.1000', '2' => '4.2000', '1X' => '1.2200', 'X2' => '1.8900', '12' => '1.2600', 'BTTS' => '1.9500', 'NO_BTTS' => '1.9200', 'OVER_2.5' => '2.1500', 'UNDER_2.5' => '1.7500', 'OVER_1.5' => '1.4000', 'UNDER_1.5' => '2.8000', 'OVER_3.5' => '3.2500', 'UNDER_3.5' => '1.3100'];

    /** @return array{home_score:int,away_score:int} */
    public function simulate(): array
    {
        $goals = [0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 4];

        return ['home_score' => $goals[random_int(0, 11)], 'away_score' => $goals[random_int(0, 11)]];
    }

    public function evaluate(object $match, string $selection): string
    {
        if (! $match->result_at || $match->result_at > now()->toDateTimeString()) {
            return 'pending';
        }
        if ($match->void) {
            return 'void';
        }
        $h = $match->home_score;
        $a = $match->away_score;
        if ($h === null || $a === null) {
            return 'pending';
        }

        return $this->verdict($h, $a, $selection);
    }

    private function quarterVerdict(int $quarters): string
    {
        return match ($quarters) {
            0 => 'void',
            1 => 'half_won',
            -1 => 'half_lost',
            default => $quarters > 0 ? 'won' : 'lost',
        };
    }

    public function payoutFactor(string $verdict, string $odds): string
    {
        return match ($verdict) {
            'won' => $odds,
            'half_won' => bcdiv(bcadd($odds, '1', 4), '2', 5),
            'half_lost' => '0.5',
            'lost' => '0',
            'void', 'pending' => '1',
            default => throw new \DomainException('Verdict inconnu'),
        };
    }

    public function verdict(int $h, int $a, string $selection): string
    {
        if ($selection === 'DNB_HOME' || $selection === 'DNB_AWAY') {
            if ($h === $a) {
                return 'void';
            }

            return ($h > $a) === ($selection === 'DNB_HOME') ? 'won' : 'lost';
        }
        if (preg_match('/^AH_(HOME|AWAY)_(-?\d+)$/D', $selection, $line)) {
            $difference = $line[1] === 'HOME' ? $h - $a : $a - $h;

            return $this->quarterVerdict(4 * $difference + (int) $line[2]);
        }
        if (preg_match('/^(OVER|UNDER)_(\d+)\.(0|25|5|75)$/D', $selection, $line)) {
            $quarters = 4 * ($h + $a - (int) $line[2]) - match ($line[3]) {
                '0' => 0, '25' => 1, '5' => 2, '75' => 3,
            };

            return $this->quarterVerdict($line[1] === 'OVER' ? $quarters : -$quarters);
        }
        if (preg_match('/^SCORE_(\d+)_(\d+)$/D', $selection, $score)) {
            return $h === (int) $score[1] && $a === (int) $score[2] ? 'won' : 'lost';
        }
        $won = match ($selection) {
            '1' => $h > $a,'X' => $h === $a,'2' => $h < $a,'1X' => $h >= $a,'X2' => $h <= $a,'12' => $h !== $a,
            'BTTS' => $h > 0 && $a > 0,'NO_BTTS' => $h === 0 || $a === 0,
            default => throw new \DomainException('Sélection inconnue'),
        };

        return $won ? 'won' : 'lost';
    }
}
