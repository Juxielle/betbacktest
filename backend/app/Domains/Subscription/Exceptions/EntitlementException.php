<?php

declare(strict_types=1);

namespace App\Domains\Subscription\Exceptions;

use RuntimeException;

final class EntitlementException extends RuntimeException
{
    /**
     * @param  array<string, mixed>  $details
     */
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $statusCode = 403,
        public readonly array $details = [],
    ) {
        parent::__construct($message);
    }
}
