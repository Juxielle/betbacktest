<?php

declare(strict_types=1);

namespace App\Domains\Identity\Enums;

enum DevicePlatform: string
{
    case WEB = 'web';
    case ANDROID = 'android';
    case IOS = 'ios';
    case DESKTOP = 'desktop';
}
