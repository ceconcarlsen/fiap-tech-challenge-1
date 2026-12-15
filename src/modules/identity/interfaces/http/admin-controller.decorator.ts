import { applyDecorators, Controller, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * Declares an administrative controller under /api/admin/<path>, protected by JWT
 * and documented in Swagger with the bearer scheme.
 */
export function AdminController(path: string, tag: string): ClassDecorator {
  return applyDecorators(
    Controller(`admin/${path}`),
    UseGuards(JwtAuthGuard),
    ApiBearerAuth(),
    ApiTags(tag),
    ApiUnauthorizedResponse({ description: 'Missing, invalid or expired JWT' }),
  );
}
