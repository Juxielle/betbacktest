<?php

declare(strict_types=1);

namespace App\Domains\Gamification;

use Illuminate\Notifications\Notification;

final class PlatformNotification extends Notification
{
    /**
     * @param  array<string, mixed>  $meta
     */
    public function __construct(
        private readonly string $category,
        private readonly string $title,
        private readonly string $body,
        private readonly array $meta = [],
    ) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'category' => $this->category,
            'title' => $this->title,
            'body' => $this->body,
            'meta' => $this->meta,
        ];
    }
}
