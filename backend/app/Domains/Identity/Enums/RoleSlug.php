<?php

declare(strict_types=1);

namespace App\Domains\Identity\Enums;

enum RoleSlug: string
{
    case VISITOR = 'visitor';
    case USER = 'user';
    case ADMIN = 'admin';
    case SUPER_ADMIN = 'super_admin';
}
