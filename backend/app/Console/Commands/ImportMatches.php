<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Domains\Simulation\Football;
use App\Shared\Support\DecimalMath;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

#[Signature('lab:import {file : JSON array of fixtures with UTC timestamps}')]
#[Description('Import fixtures, immutable prices and final scores. Existing results cannot be replaced.')]
final class ImportMatches extends Command
{
    public function handle(): int
    {
        $file = $this->argument('file');
        if (! is_file($file) || ! is_readable($file)) {
            $this->error('Fichier introuvable');

            return self::FAILURE;
        }
        try {
            $items = json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
            $sources = ['live_provider', 'verified_historical'];
            if (app()->environment('local', 'testing')) {
                $sources[] = 'synthetic_dev';
            }
            $records = validator(['fixtures' => $items], [
                'fixtures' => 'required|array|list|max:1000', 'fixtures.*.uuid' => 'required|uuid|distinct', 'fixtures.*.home' => 'required|string|max:100', 'fixtures.*.away' => 'required|string|max:100',
                'fixtures.*.kickoff_at' => 'required|date_format:Y-m-d H:i:s', 'fixtures.*.data_origin' => ['required', Rule::in($sources)],
                'fixtures.*.odds' => 'sometimes|array|list|max:500', 'fixtures.*.odds.*.selection' => ['required', 'string', Rule::in(array_keys(Football::PRICES))],
                'fixtures.*.odds.*.odds' => ['required', 'string', 'regex:/^\d{1,6}(\.\d{1,4})?$/', 'numeric', 'gt:1'],
                'fixtures.*.odds.*.captured_at' => 'required|date_format:Y-m-d H:i:s',
                'fixtures.*.result_at' => 'sometimes|date_format:Y-m-d H:i:s',
                'fixtures.*.home_score' => 'sometimes|integer|min:0|max:100', 'fixtures.*.away_score' => 'sometimes|integer|min:0|max:100', 'fixtures.*.void' => 'sometimes|boolean',
            ])->validate()['fixtures'];
            DB::transaction(function () use ($records): void {
                foreach ($records as $record) {
                    $this->store($record);
                }
            });
        } catch (ValidationException|\JsonException|\DomainException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }
        $this->info(count($records).' rencontres traitées');

        return self::SUCCESS;
    }

    /** @param array<string,mixed> $record */
    private function store(array $record): void
    {
        $base = array_intersect_key($record, array_flip(['uuid', 'home', 'away', 'data_origin', 'kickoff_at']));
        $query = DB::table('matches')->where('uuid', $base['uuid']);
        $row = $query->lockForUpdate()->first();
        if ($row && array_diff_assoc($base, (array) $row)) {
            throw new \DomainException('Rencontre incompatible');
        }
        $id = $row->id ?? DB::table('matches')->insertGetId($base);
        foreach ($record['odds'] ?? [] as $quote) {
            if ($quote['captured_at'] >= $base['kickoff_at'] || $quote['captured_at'] > now()->toDateTimeString()) {
                throw new \DomainException('Cote hors période');
            }
            $key = ['match_id' => $id, 'selection' => $quote['selection'], 'captured_at' => $quote['captured_at']];
            $old = DB::table('odds_snapshots')->where($key)->value('odds');
            if ($old === null) {
                DB::table('odds_snapshots')->insert($key + ['uuid' => Str::uuid(), 'odds' => $quote['odds']]);
            } elseif (DecimalMath::comp((string) $old, $quote['odds']) !== 0) {
                throw new \DomainException('Cote déjà figée');
            }
        }
        if (isset($record['result_at'])) {
            $void = (bool) ($record['void'] ?? false);
            if ($record['result_at'] > now()->toDateTimeString() || (! $void && ($record['result_at'] < $base['kickoff_at'] || ! isset($record['home_score'],$record['away_score'])))) {
                throw new \DomainException('Résultat incohérent');
            }
            $result = ['result_at' => $record['result_at'], 'void' => (int) $void, 'home_score' => $void ? null : $record['home_score'], 'away_score' => $void ? null : $record['away_score']];
            if ($row?->result_at && array_diff_assoc($result, (array) $row)) {
                throw new \DomainException('Résultat déjà enregistré');
            }
            $query->update($result);
        }
    }
}
